import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { startTestApp } from './helpers.js';

let app, ramesh, suresh;
before(async () => {
  app = await startTestApp();
  ramesh = app.client();
  suresh = app.client();
  await ramesh.signup();
  await suresh.signup({ name: 'Suresh', shopName: 'Suresh General Store' });
});
after(() => app.stop());

const bill = (overrides = {}) => ({
  requestId: randomUUID(),
  paymentMode: 'cash',
  items: [
    { name: 'Maggi', qty: 2, amountPaise: 2800 },
    { name: 'Parle G', qty: 1, amountPaise: 1000 },
  ],
  ...overrides,
});
const balanceOf = async (client, name) =>
  (await client.get('/api/udhaar')).body.customers.find((c) => c.name === name)?.balancePaise ?? 0;

test('the server adds up the total, and ignores a total sent by the browser', async () => {
  const res = await ramesh.post('/api/sales', { ...bill(), totalPaise: 1 });
  assert.equal(res.status, 201);
  assert.equal(res.body.sale.totalPaise, 3800);
});

test('a double tap saves the bill once', async () => {
  const same = bill({ paymentMode: 'udhaar', customerName: 'Double Tap' });
  const [a, b] = await Promise.all([ramesh.post('/api/sales', same), ramesh.post('/api/sales', same)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  assert.equal(await balanceOf(ramesh, 'Double Tap'), 3800);
});

test('udhaar goes up with a bill, down with a payment, and never below zero', async () => {
  await ramesh.post('/api/sales', bill({ paymentMode: 'udhaar', customerName: 'Mohan' }));
  await ramesh.post('/api/sales', bill({ paymentMode: 'udhaar', customerName: 'mohan' })); // same person
  assert.equal(await balanceOf(ramesh, 'Mohan'), 7600);

  const { id } = (await ramesh.get('/api/udhaar')).body.customers.find((c) => c.name === 'Mohan');
  assert.equal((await ramesh.post(`/api/customers/${id}/payments`, { amountPaise: 9999 })).status, 400);

  // Two payments of ₹50 at the same moment. Only one fits in ₹76.
  const pays = await Promise.all([1, 2].map(() => ramesh.post(`/api/customers/${id}/payments`, { amountPaise: 5000 })));
  assert.deepEqual(pays.map((p) => p.status).sort(), [201, 400]);
  assert.equal(await balanceOf(ramesh, 'Mohan'), 2600);
});

test('udhaar without a customer name is refused, and nothing is saved', async () => {
  const before = (await ramesh.get('/api/sales')).body.sales.length;
  assert.equal((await ramesh.post('/api/sales', bill({ paymentMode: 'udhaar' }))).status, 400);
  assert.equal((await ramesh.get('/api/sales')).body.sales.length, before);
});

test('cancelling a sale gives back the stock and the udhaar', async () => {
  await ramesh.post('/api/products', { name: 'Tata Salt', pricePaise: 2800, stockQty: 10 });
  const sale = bill({ paymentMode: 'udhaar', customerName: 'Cancel Me', items: [{ name: 'tata salt', qty: 3, amountPaise: 8400 }] });
  const saved = (await ramesh.post('/api/sales', sale)).body.sale;
  const stock = async () => (await ramesh.get('/api/products')).body.products.find((p) => p.name === 'Tata Salt').stockQty;
  assert.equal(await stock(), 7);

  assert.equal((await ramesh.post(`/api/sales/${saved.id}/cancel`)).status, 200);
  assert.equal(await stock(), 10);
  assert.equal(await balanceOf(ramesh, 'Cancel Me'), 0);
  assert.equal((await ramesh.post(`/api/sales/${saved.id}/cancel`)).status, 404); // not twice
});

test('staff can sell, but cannot open the dashboard or give big udhaar', async () => {
  const email = `staff-${randomUUID().slice(0, 6)}@example.com`;
  await ramesh.post('/api/staff', { name: 'Chhotu', email, password: 'helper123' });
  const staff = app.client();
  await staff.post('/api/auth/login', { email, password: 'helper123' });

  assert.equal((await staff.post('/api/sales', bill())).status, 201);
  assert.equal((await staff.get('/api/dashboard')).status, 403);
  const big = bill({ paymentMode: 'udhaar', customerName: 'Big', items: [{ name: 'Rice bag', qty: 1, amountPaise: 500_100 }] });
  assert.equal((await staff.post('/api/sales', big)).status, 403);
  assert.equal((await ramesh.post('/api/sales', { ...big, requestId: randomUUID() })).status, 201);
});

test('the items of each day add up to its bar, without cancelled bills', async () => {
  const shop = app.client();
  await shop.signup();
  const sell = async (items, daysAgo) => {
    const { sale } = (await shop.post('/api/sales', bill({ items }))).body;
    await app.pool.query(`UPDATE sales SET sold_at = (((now() AT TIME ZONE 'Asia/Kolkata')::date - $2::int) + time '00:05') AT TIME ZONE 'Asia/Kolkata' WHERE id = $1`, [sale.id, daysAgo]);
    return sale.id;
  };
  const maggi = (qty) => ({ name: 'Maggi', qty, amountPaise: qty * 1400 });
  await sell([maggi(2), { name: 'Chini', qty: 0.5, amountPaise: 2250 }], 0);
  await sell([maggi(3)], 0);
  await sell([maggi(1)], 2);
  const wrong = await sell([{ name: 'Rice', qty: 1, amountPaise: 9900 }], 2);
  await shop.post(`/api/sales/${wrong}/cancel`);
  await sell([maggi(9)], 7); // too old for the chart

  const { days } = (await shop.get('/api/dashboard')).body;
  assert.equal(days.length, 7);
  for (const d of days) assert.equal(d.items.reduce((sum, i) => sum + i.salesPaise, 0), d.salesPaise, d.day);
  assert.deepEqual(days[6].items, [{ name: 'Maggi', qty: 5, salesPaise: 7000 }, { name: 'Chini', qty: 0.5, salesPaise: 2250 }]);
  assert.deepEqual([days[6].bills, days[4].bills, days[5].bills], [2, 1, 0]);
  assert.deepEqual(days[4].items.map((i) => i.name), ['Maggi']);
  assert.deepEqual(days[5].items, []);
});

test('one shop never sees or changes another shop', async () => {
  await ramesh.post('/api/sales', bill({ paymentMode: 'udhaar', customerName: 'Secret Person' }));
  const secret = (await ramesh.get('/api/udhaar')).body.customers.find((c) => c.name === 'Secret Person');
  const sale = (await ramesh.get('/api/sales')).body.sales[0];
  const item = (await ramesh.get('/api/products')).body.products[0];

  // Suresh's lists are empty...
  assert.equal((await suresh.get('/api/sales')).body.sales.length, 0);
  assert.equal((await suresh.get('/api/udhaar')).body.customers.length, 0);
  assert.equal((await suresh.get('/api/products')).body.products.length, 0);
  assert.equal((await suresh.get('/api/dashboard')).body.udhaarTotalPaise, 0);
  // ...and guessing the real ids does not help.
  assert.equal((await suresh.get(`/api/customers/${secret.id}`)).status, 404);
  assert.equal((await suresh.post(`/api/customers/${secret.id}/payments`, { amountPaise: 100 })).status, 404);
  assert.equal((await suresh.post(`/api/sales/${sale.id}/cancel`)).status, 404);
  assert.equal((await suresh.patch(`/api/products/${item.id}`, { pricePaise: 1 })).status, 404);
});

test('Postgres itself blocks the other shop, even for a query with no WHERE', async () => {
  const { withShop } = await import('../src/db.js');
  const { shopId } = suresh.session;
  for (const table of ['sales', 'sale_items', 'products', 'customers', 'ledger_entries']) {
    for (const role of ['munim_app', 'munim_reader']) {
      const { rows } = await withShop(shopId, (db) => db.query(`SELECT count(*) AS n FROM ${table}`), { role });
      assert.equal(rows[0].n, 0, `${role} can see ${table}`);
    }
  }
  // Writing into another shop fails, the reader can't write at all, and passwords are out of reach.
  const rameshShop = ramesh.session.shopId;
  await assert.rejects(withShop(shopId, (db) => db.query("INSERT INTO customers (shop_id, name) VALUES ($1, 'x')", [rameshShop])), /row-level security/);
  await assert.rejects(withShop(shopId, (db) => db.query('DELETE FROM sales'), { role: 'munim_reader' }));
  await assert.rejects(withShop(shopId, (db) => db.query('SELECT * FROM users')), /permission denied/);
  await assert.rejects(withShop(shopId, (db) => db.query('UPDATE ledger_entries SET amount_paise = 1')), /permission denied/);
});
