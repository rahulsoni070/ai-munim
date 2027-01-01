// The only file that talks to the Postgres driver.
import pg from 'pg';
import { config } from './config.js';
import { HttpError } from './lib/httpError.js';

// Postgres sends bigint (type 20) as text, because it can be bigger than a JS number.
// Our counts and paise totals are far below 2^53, so a plain number is safe.
pg.types.setTypeParser(20, Number);
// Keep dates (type 1082) as 'YYYY-MM-DD' text, so time zones can't shift the day.
pg.types.setTypeParser(1082, (text) => text);

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL_POOLED ?? config.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  query_timeout: 15_000, // if the database stops answering, fail instead of waiting forever
  keepAlive: true,
});

// Without this, a dropped idle connection would crash the server.
pool.on('error', (error) => console.error('Idle database connection failed:', error.message));

// Runs `work` inside a transaction: all of it is saved, or none of it.
export async function inTransaction(work) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (error.message === 'Query read timeout') {
      broken = true; // closing the connection also undoes the transaction
      throw new HttpError(503, 'database_slow', 'The database did not answer. Reload to see what was saved, then try again.');
    }
    await client.query('ROLLBACK').catch(() => { broken = true; });
    throw error;
  } finally {
    client.release(broken); // true = throw this connection away, do not reuse it
  }
}

// The safe door to one shop's data. EVERY query about sales, items or udhaar goes through here.
//   role 'munim_app'     read + write
//   role 'munim_reader'  read only, used for SQL written by the AI
export async function withShop(shopId, work, { role = 'munim_app', timeoutMs = 10_000 } = {}) {
  if (!['munim_app', 'munim_reader'].includes(role)) throw new Error(`Unknown database role: ${role}`);

  return inTransaction(async (db) => {
    if (role === 'munim_reader') await db.query('SET TRANSACTION READ ONLY');
    await db.query(`SET LOCAL ROLE ${role}`);
    // "true" = only for this transaction. Row Level Security reads app.shop_id.
    await db.query(
      `SELECT set_config('app.shop_id', $1, true),
              set_config('statement_timeout', $2, true),
              set_config('TimeZone', 'Asia/Kolkata', true)`, // so "today" means today in India
      [shopId, String(timeoutMs)],
    );
    return work(db);
  });
}
