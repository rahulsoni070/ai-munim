// The only file that talks to the Postgres driver.
import pg from 'pg';
import { config } from './config.js';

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
});

// Without this, a dropped idle connection would crash the server.
pool.on('error', (error) => console.error('Idle database connection failed:', error.message));

// Runs `work` inside a transaction: all of it is saved, or none of it.
export async function inTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
