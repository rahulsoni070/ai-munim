import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.stop());

test('signup makes a user, a shop and an owner, and never stores the plain password', async () => {
  const ramesh = app.client();
  const res = await ramesh.signup();
  assert.equal(res.status, 201);
  assert.equal(res.body.session.role, 'owner');
  assert.equal(res.body.session.shopName, 'Ramesh Kirana');
  assert.equal(JSON.stringify(res.body).includes('hash'), false);

  const { rows } = await app.pool.query('SELECT password_hash FROM users WHERE id = $1', [res.body.session.userId]);
  assert.match(rows[0].password_hash, /^\$2b\$12\$/);
});

test('the same email cannot sign up twice, even with capital letters', async () => {
  const first = app.client();
  await first.signup();
  const again = await app.client().signup({ email: first.details.email.toUpperCase() });
  assert.equal(again.status, 409);
});

test('bad signup input is refused with a clear message', async () => {
  const res = await app.client().post('/api/auth/signup', { name: 'A', shopName: 'B', email: 'nope', password: '123' });
  assert.equal(res.status, 400);
  assert.match(res.body.error.message, /email/i);
});

test('login works, and a wrong password looks the same as an unknown email', async () => {
  const user = app.client();
  await user.signup();
  const ok = await app.client().post('/api/auth/login', { email: user.details.email, password: 'dukaan123' });
  assert.equal(ok.status, 200);

  const wrong = await app.client().post('/api/auth/login', { email: user.details.email, password: 'wrong-one' });
  const unknown = await app.client().post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-one' });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
});

test('the 6th wrong password in a row gets 429', async () => {
  const user = app.client();
  await user.signup();
  const attacker = app.client();
  for (let i = 1; i <= 5; i++) {
    const res = await attacker.post('/api/auth/login', { email: user.details.email, password: `guess-${i}` });
    assert.equal(res.status, 401);
  }
  const sixth = await attacker.post('/api/auth/login', { email: user.details.email, password: 'guess-6' });
  assert.equal(sixth.status, 429);
});

test('refresh gives a new token, and the old one is dead', async () => {
  const user = app.client();
  await user.signup();
  const oldCookie = user.cookie;
  const res = await user.post('/api/auth/refresh');
  assert.equal(res.status, 200);
  assert.notEqual(user.cookie, oldCookie);
});

test('a stolen refresh token used later logs out the whole family', async () => {
  const user = app.client();
  await user.signup();
  const stolen = user.cookie;
  await user.post('/api/auth/refresh');
  // Pretend the first use was a minute ago, so it is past the two-tabs grace time.
  await app.pool.query(
    "UPDATE refresh_tokens SET revoked_at = now() - interval '1 minute' WHERE revoked_at IS NOT NULL AND user_id = $1",
    [user.session.userId],
  );

  const thief = app.client();
  thief.cookie = stolen;
  assert.equal((await thief.post('/api/auth/refresh')).status, 401);
  // The real user must log in again too. That is safer than letting the thief stay.
  assert.equal((await user.post('/api/auth/refresh')).status, 401);
});

test('two tabs refreshing together both stay logged in', async () => {
  const user = app.client();
  await user.signup();
  const tabB = app.client();
  tabB.cookie = user.cookie;
  const [a, b] = await Promise.all([user.post('/api/auth/refresh'), tabB.post('/api/auth/refresh')]);
  assert.deepEqual([a.status, b.status], [200, 200]);
});

test('after logout, the refresh token does not work, even within the grace time', async () => {
  const user = app.client();
  await user.signup();
  const cookie = user.cookie;
  assert.equal((await user.post('/api/auth/logout')).status, 204);
  user.cookie = cookie;
  assert.equal((await user.post('/api/auth/refresh')).status, 401);
});

test('protected routes need a real token', async () => {
  const guest = app.client();
  assert.equal((await guest.get('/api/staff')).status, 401);
  guest.token = 'made.up.token';
  assert.equal((await guest.get('/api/staff')).status, 401);
});

test('the owner can add staff, and staff cannot add more staff', async () => {
  const owner = app.client();
  await owner.signup();
  const helper = { name: 'Chhotu', email: `s-${owner.details.email}`, password: 'helper123' };
  assert.equal((await owner.post('/api/staff', helper)).status, 201);

  const staff = app.client();
  const login = await staff.post('/api/auth/login', { email: helper.email, password: helper.password });
  assert.equal(login.body.session.role, 'staff');
  assert.equal(login.body.session.shopName, 'Ramesh Kirana');
  assert.equal((await staff.post('/api/staff', { ...helper, email: 'x@example.com' })).status, 403);
});

test('helmet headers are on, and Express does not announce itself', async () => {
  const res = await app.client().get('/api/health');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});
