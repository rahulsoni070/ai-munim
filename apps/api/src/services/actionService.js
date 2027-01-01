// Approve or cancel what the AI prepared. This is the ONLY place where an AI idea can change data.
import { HttpError } from '../lib/httpError.js';
import { recordPayment } from './customerService.js';
import { addStock } from './productService.js';
import { createSale } from './saleService.js';

const RUN = {
  record_sale: (db, user, args) => createSale(db, user, args),
  record_payment: (db, user, args) => recordPayment(db, user, args.customerId, args.amountPaise),
  add_stock: (db, user, args) => addStock(db, args.productId, args.qty),
};

export async function savePendingAction(db, user, steps) {
  const { rows } = await db.query(
    'INSERT INTO pending_actions (shop_id, user_id, steps) VALUES ($1, $2, $3) RETURNING id',
    [user.shopId, user.userId, JSON.stringify(steps)],
  );
  return rows[0].id;
}

// `db` is one transaction. If step 2 fails, step 1 is undone too, and the card stays open.
export async function approveAction(db, user, id) {
  // Changing 'pending' to 'approved' in one query means two taps can't both win.
  const { rows } = await db.query(
    `UPDATE pending_actions SET status = 'approved', decided_at = now()
      WHERE id = $1 AND status = 'pending' AND expires_at > now()
      RETURNING steps`,
    [id],
  );
  if (!rows[0]) throw new HttpError(409, 'action_closed', 'This card is already used or too old. Please ask again.');
  for (const step of rows[0].steps) await RUN[step.tool](db, user, step.args);
}

export async function cancelAction(db, id) {
  await db.query("UPDATE pending_actions SET status = 'cancelled', decided_at = now() WHERE id = $1 AND status = 'pending'", [id]);
}
