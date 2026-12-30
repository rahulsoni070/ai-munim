// Saving a bill. `db` is always a withShop() connection, so everything here is ONE transaction:
// bill + lines + stock + udhaar are saved together, or not at all.
import { HttpError } from '../lib/httpError.js';
import { checkUdhaarAllowed } from './approvalRules.js';
import { findOrCreateCustomer } from './customerService.js';

export async function createSale(db, user, sale) {
  // The total is added up HERE. A total sent by the browser or by the AI is never trusted.
  const totalPaise = sale.items.reduce((sum, item) => sum + item.amountPaise, 0);
  if (sale.paymentMode === 'udhaar') {
    if (totalPaise === 0) throw new HttpError(400, 'zero_udhaar', 'An udhaar bill needs an amount.');
    checkUdhaarAllowed({ role: user.role, amountPaise: totalPaise });
  }

  const customer = sale.customerName ? await findOrCreateCustomer(db, user.shopId, sale.customerName) : null;

  const { rows } = await db.query(
    `INSERT INTO sales (shop_id, created_by, customer_id, payment_mode, total_paise, raw_text, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (shop_id, request_id) DO NOTHING
     RETURNING id`,
    [user.shopId, user.userId, customer?.id ?? null, sale.paymentMode, totalPaise, sale.rawText ?? null, sale.requestId],
  );

  if (!rows[0]) {
    // Same requestId = the same bill was sent twice (double tap, bad network). Return the first one.
    const old = await db.query('SELECT id, total_paise AS "totalPaise" FROM sales WHERE request_id = $1', [sale.requestId]);
    return { ...old.rows[0], alreadySaved: true };
  }
  const saleId = rows[0].id;

  for (const item of sale.items) {
    const productId = await findOrCreateProduct(db, user.shopId, item);
    await db.query(
      `INSERT INTO sale_items (shop_id, sale_id, product_id, name, qty, line_total_paise)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [user.shopId, saleId, productId, item.name, item.qty, item.amountPaise],
    );
    // Stock can go below zero. That tells the owner the count was wrong, and never blocks a sale.
    await db.query('UPDATE products SET stock_qty = stock_qty - $2 WHERE id = $1 AND stock_qty IS NOT NULL', [
      productId,
      item.qty,
    ]);
  }

  if (sale.paymentMode === 'udhaar') {
    await db.query(
      `INSERT INTO ledger_entries (shop_id, customer_id, kind, amount_paise, sale_id, created_by)
       VALUES ($1, $2, 'udhaar', $3, $4, $5)`,
      [user.shopId, customer.id, totalPaise, saleId, user.userId],
    );
  }
  return { id: saleId, totalPaise, alreadySaved: false };
}

// A new item joins the shop's list by itself, with the price of one piece.
async function findOrCreateProduct(db, shopId, item) {
  const { rows } = await db.query(
    `INSERT INTO products (shop_id, name, price_paise) VALUES ($1, $2, $3)
     ON CONFLICT (shop_id, lower(name)) DO UPDATE SET name = products.name
     RETURNING id`,
    [shopId, item.name, Math.round(item.amountPaise / item.qty)],
  );
  return rows[0].id;
}

export async function listSales(db, { limit = 20 } = {}) {
  const { rows } = await db.query(
    `SELECT s.id, s.sold_at AS "soldAt", s.payment_mode AS "paymentMode", s.total_paise AS "totalPaise",
            s.cancelled_at AS "cancelledAt", c.name AS customer,
            (SELECT string_agg(trim_scale(i.qty) || ' ' || i.name, ', ') FROM sale_items i WHERE i.sale_id = s.id) AS items
       FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
      ORDER BY s.sold_at DESC LIMIT $1`,
    [limit],
  );
  return rows;
}

// A mistake is cancelled, not deleted, so the register always tells the full story.
export async function cancelSale(db, user, saleId) {
  const { rows } = await db.query(
    `UPDATE sales SET cancelled_at = now() WHERE id = $1 AND cancelled_at IS NULL
     RETURNING id, customer_id, payment_mode, total_paise`,
    [saleId],
  );
  const sale = rows[0];
  if (!sale) throw new HttpError(404, 'sale_not_found', 'This sale was not found, or is already cancelled.');

  await db.query(
    `UPDATE products p SET stock_qty = p.stock_qty + i.qty
       FROM (SELECT product_id, SUM(qty) AS qty FROM sale_items WHERE sale_id = $1 GROUP BY product_id) i
      WHERE p.id = i.product_id AND p.stock_qty IS NOT NULL`,
    [saleId],
  );
  if (sale.payment_mode === 'udhaar') {
    await db.query(
      `INSERT INTO ledger_entries (shop_id, customer_id, kind, amount_paise, sale_id, created_by)
       VALUES ($1, $2, 'cancel', $3, $4, $5)`,
      [user.shopId, sale.customer_id, -sale.total_paise, saleId, user.userId],
    );
  }
}
