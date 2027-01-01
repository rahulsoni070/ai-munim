// The owner's home page. Every number is counted by SQL.
import { listLowStock } from './productService.js';

export async function getDashboard(db) {
  const today = await db.query(
    `SELECT coalesce(SUM(total_paise), 0)::bigint AS "salesPaise",
            COUNT(*)::int AS bills,
            coalesce(SUM(total_paise) FILTER (WHERE payment_mode = 'udhaar'), 0)::bigint AS "udhaarPaise"
       FROM sales
      WHERE sold_at >= current_date AND cancelled_at IS NULL`,
  );

  // generate_series makes a row for every day, so a day with no sales shows as 0 and not as a gap.
  const days = await db.query(
    `SELECT day::date AS day, coalesce(SUM(s.total_paise), 0)::bigint AS "salesPaise", COUNT(s.id)::int AS bills
       FROM generate_series(current_date - 6, current_date, interval '1 day') AS day
       LEFT JOIN sales s ON s.sold_at >= day AND s.sold_at < day + interval '1 day' AND s.cancelled_at IS NULL
      GROUP BY day ORDER BY day`,
  );

  // What was sold on each of those days. Same rules as the chart (India time, no cancelled bills),
  // so the lines of a day always add up to its bar.
  const sold = await db.query(
    `SELECT s.sold_at::date AS day, i.name, SUM(i.qty)::float8 AS qty, SUM(i.line_total_paise)::bigint AS "salesPaise"
       FROM sale_items i JOIN sales s ON s.id = i.sale_id
      WHERE s.sold_at >= current_date - 6 AND s.sold_at < current_date + 1 AND s.cancelled_at IS NULL
      GROUP BY 1, i.name ORDER BY "salesPaise" DESC, i.name`,
  );

  const topItems = await db.query(
    `SELECT i.name, SUM(i.qty)::float8 AS qty, SUM(i.line_total_paise)::bigint AS "salesPaise"
       FROM sale_items i JOIN sales s ON s.id = i.sale_id
      WHERE s.sold_at >= current_date - 6 AND s.cancelled_at IS NULL
      GROUP BY i.name ORDER BY qty DESC, "salesPaise" DESC LIMIT 5`,
  );

  const udhaar = await db.query('SELECT coalesce(SUM(amount_paise), 0)::bigint AS "totalPaise" FROM ledger_entries');

  return {
    today: today.rows[0],
    days: days.rows.map((d) => ({
      ...d,
      items: sold.rows.filter((i) => i.day === d.day).map(({ name, qty, salesPaise }) => ({ name, qty, salesPaise })),
    })),
    topItems: topItems.rows,
    udhaarTotalPaise: udhaar.rows[0].totalPaise,
    lowStock: await listLowStock(db),
  };
}
