-- migrate:up

-- 📒 The udhaar register. Rows are only ADDED, never changed.
-- Balance = SUM(amount_paise). There is no "balance" column that could go wrong.
CREATE TABLE ledger_entries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id      uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id  uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('udhaar', 'payment', 'cancel')),
  amount_paise integer NOT NULL,          -- plus = customer owes more, minus = owes less
  sale_id      uuid,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id),
  FOREIGN KEY (shop_id, sale_id) REFERENCES sales (shop_id, id),
  CHECK ((kind = 'udhaar' AND amount_paise > 0) OR (kind <> 'udhaar' AND amount_paise < 0))
);
CREATE INDEX ledger_customer_idx ON ledger_entries (shop_id, customer_id, created_at);

-- migrate:down

DROP TABLE ledger_entries;
