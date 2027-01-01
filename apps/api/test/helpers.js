// Every test file gets its own fresh database, built from the real migrations.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/postgres';
const MIGRATIONS = fileURLToPath(new URL('../../../db/migrations/', import.meta.url));

// dbmate files hold both directions in one file. We need the "up" part here.
export function upPart(sql) {
  return sql.split('-- migrate:down')[0].replace('-- migrate:up', '');
}
export function downPart(sql) {
  return sql.split('-- migrate:down')[1] ?? '';
}
export function migrationFiles() {
  return readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(MIGRATIONS + name, 'utf8') }));
}

export async function startTestApp({ env = {} } = {}) {
  const dbName = `munim_test_${randomUUID().slice(0, 8)}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`);

  const url = new URL(ADMIN_URL);
  url.pathname = `/${dbName}`;
  const setup = new pg.Client({ connectionString: url.href });
  await setup.connect();
  for (const file of migrationFiles()) await setup.query(upPart(file.sql));
  await setup.end();

  // config.js reads the environment when it is first imported, so set it BEFORE importing.
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: url.href,
    DATABASE_URL_POOLED: '',
    JWT_SECRET: 'test-secret-test-secret-test-secret!',
    LLM_API_KEY: '',
    AI_SERVICE_URL: '',
    ...env,
  });
  const { createApp } = await import('../src/app.js');
  const { pool } = await import('../src/db.js');
  const server = await new Promise((resolve) => {
    const s = createApp().listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  return {
    pool,
    baseUrl,
    client: () => new TestClient(baseUrl),
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await admin.query(`DROP DATABASE ${dbName} WITH (FORCE)`);
      await admin.end();
    },
  };
}

// A tiny browser: it remembers the cookie and the access token.
export class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  async call(method, path, body) {
    const res = await fetch(this.baseUrl + path, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(this.token && { authorization: `Bearer ${this.token}` }),
        ...(this.cookie && { cookie: this.cookie }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (json?.accessToken) this.token = json.accessToken;
    return { status: res.status, body: json, headers: res.headers };
  }

  get = (path) => this.call('GET', path);
  post = (path, body = {}) => this.call('POST', path, body);
  patch = (path, body) => this.call('PATCH', path, body);

  async signup(overrides = {}) {
    const email = `u${randomUUID().slice(0, 8)}@example.com`;
    const details = { name: 'Ramesh', shopName: 'Ramesh Kirana', city: 'Jaipur', email, password: 'dukaan123', ...overrides };
    const res = await this.post('/api/auth/signup', details);
    this.session = res.body.session;
    this.details = details;
    return res;
  }
}
