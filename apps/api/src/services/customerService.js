// Customers and their udhaar register.
import { HttpError } from '../lib/httpError.js';

// Balance is always counted from the register, never stored.
export async function listUdhaar(db, { minPaise = 1 } = {}) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.phone,
            SUM(l.amount_paise)::bigint AS "balancePaise",
            MAX(l.created_at) FILTER (WHERE l.kind = 'payment') AS "lastPaidAt"
       FROM customers c
       JOIN ledger_entries l ON l.customer_id = c.id AND l.shop_id = c.shop_id
      GROUP BY c.id, c.name, c.phone
     HAVING SUM(l.amount_paise) >= $1
      ORDER BY "balancePaise" DESC, c.name`,
    [minPaise],
  );
  return rows;
}

export async function getRegister(db, customerId) {
  const { rows: found } = await db.query('SELECT id, name, phone FROM customers WHERE id = $1', [customerId]);
  if (!found[0]) throw new HttpError(404, 'customer_not_found', 'This customer is not in your shop.');

  const { rows: entries } = await db.query(
    `SELECT l.id, l.kind, l.amount_paise AS "amountPaise", l.created_at AS "createdAt",
            -- running balance after each entry
            SUM(l.amount_paise) OVER (ORDER BY l.created_at, l.id)::bigint AS "balancePaise",
            (SELECT string_agg(i.name, ', ' ORDER BY i.name) FROM sale_items i WHERE i.sale_id = l.sale_id) AS items
       FROM ledger_entries l
      WHERE l.customer_id = $1
      ORDER BY l.created_at DESC, l.id DESC`,
    [customerId],
  );
  return { ...found[0], balancePaise: entries[0]?.balancePaise ?? 0, entries };
}

export async function findOrCreateCustomer(db, shopId, name) {
  // ON CONFLICT: if two sales add "Ramesh" at the same moment, we still get one Ramesh.
  const { rows } = await db.query(
    `INSERT INTO customers (shop_id, name) VALUES ($1, $2)
     ON CONFLICT (shop_id, lower(name)) DO UPDATE SET name = customers.name
     RETURNING id, name`,
    [shopId, name],
  );
  return rows[0];
}

export async function recordPayment(db, user, customerId, amountPaise) {
  // Lock the customer, so two payments at the same moment are counted one after the other.
  const { rows } = await db.query('SELECT id, name FROM customers WHERE id = $1 FOR UPDATE', [customerId]);
  const customer = rows[0];
  if (!customer) throw new HttpError(404, 'customer_not_found', 'This customer is not in your shop.');

  const { rows: sum } = await db.query(
    'SELECT coalesce(SUM(amount_paise), 0)::bigint AS balance FROM ledger_entries WHERE customer_id = $1',
    [customerId],
  );
  const before = sum[0].balance;
  if (amountPaise > before) {
    throw new HttpError(400, 'too_much', `${customer.name} owes only ₹${before / 100}. Check the amount.`);
  }
  await db.query(
    `INSERT INTO ledger_entries (shop_id, customer_id, kind, amount_paise, created_by)
     VALUES ($1, $2, 'payment', $3, $4)`,
    [user.shopId, customerId, -amountPaise, user.userId],
  );
  return { customer: customer.name, balancePaise: before - amountPaise };
}

export async function setPhone(db, customerId, phone) {
  const { rowCount } = await db.query('UPDATE customers SET phone = $2 WHERE id = $1', [customerId, phone]);
  if (!rowCount) throw new HttpError(404, 'customer_not_found', 'This customer is not in your shop.');
}
