// Signup, login, and the two kinds of token.
//
//   access token   short life (15 min), sent with every request, kept in memory
//   refresh token  long life (7 days), kept in an httpOnly cookie, used ONCE
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { inTransaction, pool } from '../db.js';
import { HttpError } from '../lib/httpError.js';

const BCRYPT_COST = 12;
const REUSE_GRACE_MS = 10_000;

// Compared against when the email is unknown, so both cases take the same time.
// Otherwise an attacker could learn which emails have an account.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', BCRYPT_COST);

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export async function signup({ name, shopName, city, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  try {
    // User + shop + owner membership: all three rows, or none.
    const account = await inTransaction(async (db) => {
      const user = await db.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
        [name, email, passwordHash],
      );
      const shop = await db.query('INSERT INTO shops (name, city) VALUES ($1, $2) RETURNING id', [
        shopName,
        city || null,
      ]);
      await db.query("INSERT INTO memberships (user_id, shop_id, role) VALUES ($1, $2, 'owner')", [
        user.rows[0].id,
        shop.rows[0].id,
      ]);
      return { userId: user.rows[0].id, shopId: shop.rows[0].id };
    });
    return startSession(account);
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'email_taken', 'This email already has an account.');
    throw error;
  }
}

export async function login({ email, password }) {
  const { rows } = await pool.query(
    `SELECT u.id AS "userId", u.password_hash AS "passwordHash", m.shop_id AS "shopId"
       FROM users u
       JOIN memberships m ON m.user_id = u.id
      WHERE u.email = $1
      ORDER BY m.created_at
      LIMIT 1`,
    [email],
  );
  const user = rows[0];
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  // The same message for "no such email" and "wrong password", on purpose.
  if (!user || !passwordOk) throw new HttpError(401, 'wrong_login', 'Wrong email or password.');
  return startSession(user);
}

// A new login = a new "family" of refresh tokens.
async function startSession({ userId, shopId }) {
  return issueTokens(pool, { userId, shopId, familyId: randomUUID() });
}

async function issueTokens(db, { userId, shopId, familyId }) {
  const session = await loadSession(db, userId, shopId);
  if (!session) throw new HttpError(401, 'session_over', 'Please log in again.');

  const refreshToken = randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO refresh_tokens (user_id, shop_id, family_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
    [userId, shopId, familyId, hashToken(refreshToken), config.REFRESH_TOKEN_DAYS],
  );

  const accessToken = jwt.sign({ shopId, role: session.role }, config.JWT_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: `${config.ACCESS_TOKEN_MINUTES}m`,
  });
  return { accessToken, refreshToken, session };
}

// What the website needs to know about the logged-in person.
async function loadSession(db, userId, shopId) {
  const { rows } = await db.query(
    `SELECT u.id AS "userId", u.name, u.email, m.role, s.id AS "shopId", s.name AS "shopName", s.city
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       JOIN shops s ON s.id = m.shop_id
      WHERE m.user_id = $1 AND m.shop_id = $2`,
    [userId, shopId],
  );
  return rows[0];
}

// Swap an old refresh token for a new pair ("rotation").
export async function refresh(oldToken) {
  if (!oldToken) throw new HttpError(401, 'no_session', 'Please log in.');

  const outcome = await inTransaction(async (db) => {
    // FOR UPDATE: if two requests bring the same token, the second one waits.
    const { rows } = await db.query('SELECT * FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE', [
      hashToken(oldToken),
    ]);
    const token = rows[0];
    if (!token || token.expires_at < new Date()) return { ok: false };

    if (token.revoked_at) {
      // This token was used before. Two browser tabs can do that by accident within
      // seconds. Later than that, somebody may have stolen it: end the whole family.
      const familyAlive = await db.query(
        'SELECT 1 FROM refresh_tokens WHERE family_id = $1 AND revoked_at IS NULL LIMIT 1',
        [token.family_id],
      );
      const justNow = Date.now() - token.revoked_at.getTime() < REUSE_GRACE_MS;
      if (!justNow || familyAlive.rowCount === 0) {
        await revokeFamily(db, token.family_id);
        return { ok: false }; // returned, not thrown, so the revoke is saved
      }
    }

    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [token.id]);
    const tokens = await issueTokens(db, {
      userId: token.user_id,
      shopId: token.shop_id,
      familyId: token.family_id,
    });
    return { ok: true, tokens };
  });

  if (!outcome.ok) throw new HttpError(401, 'session_over', 'Please log in again.');
  return outcome.tokens;
}

export async function logout(token) {
  if (!token) return;
  const { rows } = await pool.query('SELECT family_id FROM refresh_tokens WHERE token_hash = $1', [hashToken(token)]);
  if (rows[0]) await revokeFamily(pool, rows[0].family_id);
}

function revokeFamily(db, familyId) {
  return db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [
    familyId,
  ]);
}

// Owner adds a helper who can record sales.
export async function addStaff(shopId, { name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  try {
    return await inTransaction(async (db) => {
      const { rows } = await db.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, passwordHash],
      );
      await db.query("INSERT INTO memberships (user_id, shop_id, role) VALUES ($1, $2, 'staff')", [rows[0].id, shopId]);
      return { ...rows[0], role: 'staff' };
    });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'email_taken', 'This email already has an account.');
    throw error;
  }
}

export async function listStaff(shopId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, m.role
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.shop_id = $1 ORDER BY m.role, u.name`,
    [shopId],
  );
  return rows;
}
