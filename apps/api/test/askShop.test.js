import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { startFakeModel } from './fakeModel.js';
import { startTestApp } from './helpers.js';

const cases = JSON.parse(readFileSync(new URL('../../../evals/sql-guard.json', import.meta.url)));
let app, model, ramesh, suresh, ask;
before(async () => {
  model = await startFakeModel();
  app = await startTestApp({ env: { LLM_API_KEY: 'fake', LLM_BASE_URL: model.url, LLM_MODEL: 'fake-model' } });
  [ramesh, suresh] = [app.client(), app.client()];
  await ramesh.signup();
  await suresh.signup();
  const sell = (who, name, rupees) => who.post('/api/sales', { requestId: randomUUID(), paymentMode: 'cash', items: [{ name, qty: 2, amountPaise: rupees * 100 }] });
  await sell(ramesh, 'Maggi', 28);
  await sell(ramesh, 'Bread', 80.5);
  await sell(suresh, 'Secret', 999);
  ask = await import('../src/ai/askShop.js');
});
after(async () => { await app.stop(); model.stop(); });

test('the guard refuses every trick on the list', async () => {
  const { guardSql, SqlRefused } = await import('../src/ai/sqlGuard.js');
  for (const [sql, why] of cases.refuse) await assert.rejects(guardSql(sql), SqlRefused, `let through: ${why}`);
});

test('the guard allows normal questions, and they run', async () => {
  for (const sql of cases.allow) await ask.runAndAnswer(ramesh.session, sql, 'x');
});

test('an answer holds only this shop, and its number comes from SQL', async () => {
  model.willAnswer({ sql: 'SELECT SUM(total_rupees) AS sales_rupees FROM sales', title: 'Total bikri' });
  const answer = await ask.askShop(ramesh.session, 'total kitna becha?');
  assert.equal(answer.text, 'Total bikri: ₹108.50');
  const items = await ask.runAndAnswer(ramesh.session, 'SELECT DISTINCT item FROM sale_items', 'Items');
  assert.equal(items.rows.some((r) => r.item === 'Secret'), false);
});

test('a refused SQL goes back to the AI once, then we give up politely', async () => {
  model.willAnswer({ sql: 'DROP TABLE sales', title: 'x' }, { sql: 'SELECT count(*) AS bills FROM sales', title: 'Bills' });
  assert.equal((await ask.askShop(ramesh.session, 'q')).text, 'Bills: 2');
  model.willAnswer({ sql: 'DROP TABLE sales', title: 'x' }, { sql: 'DELETE FROM sales', title: 'x' });
  assert.equal((await ask.askShop(ramesh.session, 'q')).type, 'text');
  assert.equal((await ramesh.get('/api/sales')).body.sales.length, 2);
});

test('even if the guard had a hole, the database role cannot write', async () => {
  const { withShop } = await import('../src/db.js');
  for (const sql of ['DELETE FROM public.sales', 'UPDATE public.products SET price_paise = 0', 'SELECT * FROM public.users']) {
    await assert.rejects(withShop(ramesh.session.shopId, (db) => db.query(sql), { role: 'munim_reader' }), (e) => ['42501', '25006'].includes(e.code));
  }
});
