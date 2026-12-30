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
