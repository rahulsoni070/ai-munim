import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startFakeModel } from './fakeModel.js';
import { startTestApp } from './helpers.js';

let app, model, ramesh;
before(async () => {
  model = await startFakeModel();
  app = await startTestApp({ env: { LLM_API_KEY: 'fake', LLM_BASE_URL: model.url, LLM_MODEL: 'fake-model', LLM_FALLBACK_MODEL: 'fake-backup' } });
  ramesh = app.client();
  await ramesh.signup();
  await ramesh.post('/api/products', { name: 'Maggi', pricePaise: 1400 });
});
after(async () => { await app.stop(); model.stop(); });

const parse = (text) => ramesh.post('/api/ai/parse-sale', { text });
const sale = (items, rest = {}) => ({ items, customer: null, payment: 'cash', ...rest });

test('reading a sale gives a draft, saves nothing, and logs the AI call', async () => {
  model.willAnswer(sale([{ name: 'maggi', qty: 2, amount: 28 }], { customer: 'Mohan', payment: 'udhaar' }));
  const res = await parse('2 maggi 28 Mohan udhaar');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.draft.items[0], { name: 'Maggi', qty: 2, amountPaise: 2800, isNew: false, note: '' });
  assert.equal(res.body.draft.customerName, 'Mohan');
  assert.equal((await ramesh.get('/api/sales')).body.sales.length, 0);
  const { rows } = await app.pool.query('SELECT model, input_tokens, ok FROM llm_calls');
  assert.deepEqual(rows, [{ model: 'fake-model', input_tokens: 100, ok: true }]);
});

test('a price the AI made up is thrown away', async () => {
  model.willAnswer(sale([{ name: 'Pepsi', qty: 1, amount: 40 }]));
  const { draft } = (await parse('ek pepsi')).body;
  assert.equal(draft.items[0].amountPaise, null);
  assert.match(draft.items[0].note, /Enter the price/);
});

test('"2 maggi 14" uses the price of one piece', async () => {
  model.willAnswer(sale([{ name: 'Maggi', qty: 2, amount: 14 }]));
  assert.equal((await parse('2 maggi 14')).body.draft.items[0].amountPaise, 2800);
});

test('a badly shaped answer is sent back once to be fixed', async () => {
  model.requests.length = 0;
  model.willAnswer('Sure! Here is your bill', sale([{ name: 'Maggi', qty: 1, amount: null }]));
  assert.equal((await parse('1 maggi')).status, 200);
  assert.equal(model.requests.length, 2);
  assert.match(model.requests[1].messages.at(-1).content, /not valid/);
});

test('when the first model is down, the backup model answers', async () => {
  model.requests.length = 0;
  model.willAnswer({ status: 400 }, sale([{ name: 'Maggi', qty: 1, amount: null }]));
  assert.equal((await parse('1 maggi')).status, 200);
  assert.deepEqual(model.requests.map((r) => r.model), ['fake-model', 'fake-backup']);
});

test('when every model is down, the user gets a clear message', async () => {
  model.willAnswer({ status: 400 }, { status: 400 });
  const res = await parse('1 maggi');
  assert.equal(res.status, 503);
  assert.match(res.body.error.message, /by hand/);
});

test('JavaScript makes the same local vectors as Python', async () => {
  const { readFileSync } = await import('node:fs');
  const { embedLocal } = await import('../src/ai/embeddings.js');
  const { cases } = JSON.parse(readFileSync(new URL('../../../evals/embedding-check.json', import.meta.url)));
  for (const { text, nonzero } of cases) {
    const mine = embedLocal(text);
    mine.forEach((value, i) => assert.ok(Math.abs(value - (nonzero[i] ?? 0)) < 1e-5, `${text} differs at ${i}`));
  }
});
