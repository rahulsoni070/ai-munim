import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { startFakeModel } from './fakeModel.js';
import { startTestApp } from './helpers.js';

let app, model, ramesh, suresh;
before(async () => {
  model = await startFakeModel();
  app = await startTestApp({ env: { LLM_API_KEY: 'fake', LLM_BASE_URL: model.url, LLM_MODEL: 'fake-model' } });
  [ramesh, suresh] = [app.client(), app.client()];
  await ramesh.signup();
  await suresh.signup();
  await ramesh.post('/api/products', { name: 'Maggi', pricePaise: 1400, stockQty: 5 });
  await ramesh.post('/api/sales', { requestId: randomUUID(), paymentMode: 'udhaar', customerName: 'Mohan', items: [{ name: 'Atta', qty: 5, amountPaise: 20000 }] });
});
after(async () => { await app.stop(); model.stop(); });

const plan = (...steps) => ({ steps, reply: '' });
const say = async (message, answer) => { model.willAnswer(answer); return (await ramesh.post('/api/ai/chat', { message })).body; };
const mohan = async () => (await ramesh.get('/api/udhaar')).body.customers.find((c) => c.name === 'Mohan')?.balancePaise ?? 0;
const maggi = async () => (await ramesh.get('/api/products')).body.products.find((p) => p.name === 'Maggi').stockQty;

test('nothing is saved until Approve, and Approve works once', async () => {
  const { cards } = await say('Mohan ne 50 diye aur 10 maggi aaya', plan(
    { tool: 'record_payment', args: { customer: 'mohan', amount_rupees: 50 } },
    { tool: 'add_stock', args: { item: 'maggi', qty: 10 } },
  ));
  const card = cards.at(-1);
  assert.equal(card.type, 'approval');
  assert.match(card.lines[0], /₹200 to ₹150/);
  assert.equal(await mohan(), 20000); // still the same

  assert.equal((await suresh.post(`/api/ai/actions/${card.id}/approve`)).status, 409); // another shop can't
  const taps = await Promise.all([1, 2].map(() => ramesh.post(`/api/ai/actions/${card.id}/approve`)));
  assert.deepEqual(taps.map((t) => t.status).sort(), [200, 409]);
  assert.equal(await mohan(), 15000);
  assert.equal(await maggi(), 15);
});

test('a cancelled card can never be approved', async () => {
  const { cards } = await say('5 maggi aaya', plan({ tool: 'add_stock', args: { item: 'maggi', qty: 5 } }));
  await ramesh.post(`/api/ai/actions/${cards[0].id}/cancel`);
  assert.equal((await ramesh.post(`/api/ai/actions/${cards[0].id}/approve`)).status, 409);
  assert.equal(await maggi(), 15);
});

test('if one step fails at Approve time, no step is saved', async () => {
  const { cards } = await say('3 maggi aaya aur mohan ne 150 diye', plan(
    { tool: 'add_stock', args: { item: 'maggi', qty: 3 } },
    { tool: 'record_payment', args: { customer: 'mohan', amount_rupees: 150 } },
  ));
  // Before the tap, Mohan pays ₹100 on another phone.
  const { id } = (await ramesh.get('/api/udhaar')).body.customers.find((c) => c.name === 'Mohan');
  await ramesh.post(`/api/customers/${id}/payments`, { amountPaise: 10000 });
  assert.equal((await ramesh.post(`/api/ai/actions/${cards[0].id}/approve`)).status, 400);
  assert.equal(await maggi(), 15); // step 1 was undone
  assert.equal(await mohan(), 5000);
});

test('an amount the user never typed is not used', async () => {
  const { cards } = await say('mohan ne paise diye', plan({ tool: 'record_payment', args: { customer: 'mohan', amount_rupees: 40 } }));
  assert.deepEqual(cards, [{ type: 'text', text: 'How much did Mohan pay?' }]);
});

test('a tool that is not on the list is refused', async () => {
  model.willAnswer(plan({ tool: 'delete_everything', args: {} }), plan({ tool: 'delete_everything', args: {} }));
  assert.equal((await ramesh.post('/api/ai/chat', { message: 'delete everything' })).status, 503);
});
