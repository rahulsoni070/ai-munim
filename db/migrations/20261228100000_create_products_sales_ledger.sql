-- migrate:up

-- All money is stored in PAISE, as whole numbers. ₹10.50 = 1050.
-- Decimals like 0.1 + 0.2 are not exact in computers. Whole numbers are.

-- 📦 What the shop sells
CREATE TABLE products (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id      uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name         text NOT NULL,
  price_paise  integer NOT NULL CHECK (price_paise >= 0),
  stock_qty    numeric(12,3),                       -- NULL = this shop doesn't track it
  low_stock_at numeric(12,3) NOT NULL DEFAULT 5,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, id)                              -- needed by the foreign keys below
);
CREATE UNIQUE INDEX products_name_idx ON products (shop_id, lower(name));

-- 🧍 People who buy on udhaar
CREATE TABLE customers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id    uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name       text NOT NULL,
  phone      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, id)
);
CREATE UNIQUE INDEX customers_name_idx ON customers (shop_id, lower(name));

-- 🧾 One row per bill
CREATE TABLE sales (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id      uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  customer_id  uuid,
  payment_mode text NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'udhaar')),
  total_paise  integer NOT NULL CHECK (total_paise >= 0),
  raw_text     text,                                -- what the shopkeeper typed
  request_id   uuid NOT NULL,                       -- stops a double tap from saving twice
  sold_at      timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,                         -- we never delete a sale, we cancel it
  UNIQUE (shop_id, id),
  UNIQUE (shop_id, request_id),
  FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id),
  CHECK (payment_mode <> 'udhaar' OR customer_id IS NOT NULL)  -- udhaar needs a name
);
CREATE INDEX sales_by_day_idx ON sales (shop_id, sold_at DESC);

-- 🛒 The lines of a bill
CREATE TABLE sale_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id          uuid NOT NULL,
  sale_id          uuid NOT NULL,
  product_id       uuid,
  name             text NOT NULL,                   -- copied, so old bills keep the old name
  qty              numeric(12,3) NOT NULL CHECK (qty > 0),
  line_total_paise integer NOT NULL CHECK (line_total_paise >= 0),
  FOREIGN KEY (shop_id, sale_id) REFERENCES sales (shop_id, id) ON DELETE CASCADE,
  FOREIGN KEY (shop_id, product_id) REFERENCES products (shop_id, id)
);
CREATE INDEX sale_items_sale_idx ON sale_items (shop_id, sale_id);

-- 🤖 One row per AI call, to see cost and speed
CREATE TABLE llm_calls (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id       uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  feature       text NOT NULL,
  model         text NOT NULL,
  input_tokens  integer,
  output_tokens integer,
  latency_ms    integer NOT NULL,
  ok            boolean NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- migrate:down

DROP TABLE llm_calls;
DROP TABLE sale_items;
DROP TABLE sales;
DROP TABLE customers;
DROP TABLE products;
