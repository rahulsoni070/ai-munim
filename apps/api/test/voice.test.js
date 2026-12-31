// Spoken Hindi arrives in Hindi letters. It must find the same customer and the same items.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { toHinglish } from '@ai-munim/shared';
import { startTestApp } from './helpers.js';

let app, ramesh;
before(async () => {
  app = await startTestApp(); // no AI key: the simple rules
  ramesh = app.client();
  await ramesh.signup();
  await ramesh.post('/api/products', { name: 'Maggi', pricePaise: 1400, stockQty: 50 });
  await ramesh.post('/api/products', { name: 'Parle G', pricePaise: 1000 });
  await ramesh.post('/api/sales', { requestId: randomUUID(), paymentMode: 'udhaar', customerName: 'Deepak', items: [{ name: 'Maggi', qty: 10, amountPaise: 14000 }] });
});
after(() => app.stop());

test('Hindi letters become Hinglish', () => {
  const cases = {
    'रमेश को दो मैगी अट्ठाईस उधार': 'ramesh ko 2 maggi 28 udhaar',
    'रमेश ने एक सौ बीस रुपये दिए': 'ramesh ne 120 rupaye diye',
    'मैगी एक सौ दो पारले जी': 'maggi 100 2 parle g', // दो starts the next item
    'प्रिया को दो मैगी उधार लिख दो': 'priya ko 2 maggi udhaar likh do', // the last दो is not 2
    'आधा किलो चीनी, साढ़े तीन किलो आटा': '0.5 kilo chini, 3.5 kilo atta',
    'इस हफ्ते सबसे ज़्यादा क्या बिका': 'is hafte sabse zyada kya bika',
    '२ मैगी २८': '2 maggi 28',
    '2 maggi 28, Ramesh udhaar': '2 maggi 28, Ramesh udhaar', // English letters stay as they are
  };
  for (const [hindi, hinglish] of Object.entries(cases)) assert.equal(toHinglish(hindi), hinglish);
});

test('a spoken line without commas makes the right bill, for the customer we already have, and saves nothing', async () => {
  const { draft } = (await ramesh.post('/api/ai/parse-sale', { text: 'दो मैगी अट्ठाईस एक पारले जी दस दीपक उधार' })).body;
  assert.deepEqual(draft.items.map((i) => [i.name, i.qty, i.amountPaise]), [['Maggi', 2, 2800], ['Parle G', 1, 1000]]);
  assert.equal(draft.customerName, 'Deepak');
  assert.equal(draft.isNewCustomer, false);
  assert.equal((await ramesh.get('/api/sales')).body.sales.length, 1); // only the one from the start
});

test('a spoken payment only makes an Approve card', async () => {
  const { cards } = (await ramesh.post('/api/ai/chat', { message: 'दीपक ने सौ रुपये दिए' })).body;
  assert.equal(cards[0].type, 'approval');
  assert.deepEqual([cards[0].changes[0].from, cards[0].changes[0].to], ['₹140', '₹40']);
  assert.equal((await ramesh.get('/api/udhaar')).body.customers[0].balancePaise, 14000);
});
