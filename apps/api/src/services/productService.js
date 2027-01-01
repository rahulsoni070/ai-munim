import { HttpError } from '../lib/httpError.js';

const COLUMNS = `id, name, price_paise AS "pricePaise",
  stock_qty::float8 AS "stockQty", low_stock_at::float8 AS "lowStockAt"`;

export async function listProducts(db) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM products ORDER BY lower(name)`);
  return rows;
}

export async function listLowStock(db) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM products
      WHERE stock_qty IS NOT NULL AND stock_qty <= low_stock_at
      ORDER BY stock_qty, lower(name)`,
  );
  return rows;
}

export async function addProduct(db, shopId, p) {
  const { rows } = await db.query(
    `INSERT INTO products (shop_id, name, price_paise, stock_qty, low_stock_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (shop_id, lower(name)) DO NOTHING RETURNING ${COLUMNS}`,
    [shopId, p.name, p.pricePaise, p.stockQty ?? null, p.lowStockAt],
  );
  if (!rows[0]) throw new HttpError(409, 'item_exists', `${p.name} is already in your list.`);
  return rows[0];
}

export async function changeProduct(db, id, change) {
  const { rows } = await db.query(
    `UPDATE products
        SET price_paise  = coalesce($2, price_paise),
            stock_qty    = CASE WHEN $3 THEN $4::numeric ELSE stock_qty END,
            low_stock_at = coalesce($5, low_stock_at)
      WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, change.pricePaise ?? null, change.stockQty !== undefined, change.stockQty ?? null, change.lowStockAt ?? null],
  );
  if (!rows[0]) throw new HttpError(404, 'item_not_found', 'This item is not in your list.');
  return rows[0];
}

export async function addStock(db, productId, qty) {
  const { rows } = await db.query(
    `UPDATE products SET stock_qty = coalesce(stock_qty, 0) + $2 WHERE id = $1 RETURNING ${COLUMNS}`,
    [productId, qty],
  );
  if (!rows[0]) throw new HttpError(404, 'item_not_found', 'This item is not in your list.');
  return rows[0];
}
