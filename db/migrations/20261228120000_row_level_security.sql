-- migrate:up

-- 🔐 Row Level Security: Postgres itself hides other shops' rows.
-- Even if we forget "WHERE shop_id = ..." in some query, nothing leaks.
--
-- Two roles without a password. The API logs in with its normal user, then switches
-- to one of these inside every transaction (see withShop in apps/api/src/db.js):
--   munim_app     reads and writes one shop
--   munim_reader  only reads one shop (used for SQL written by the AI)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'munim_app') THEN
    CREATE ROLE munim_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'munim_reader') THEN
    CREATE ROLE munim_reader NOLOGIN;
  END IF;
END $$;

-- Let the user who runs this migration switch to both roles.
GRANT munim_app, munim_reader TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO munim_app, munim_reader;

-- Which shop is this transaction for? The API sets it from the login token.
CREATE FUNCTION current_shop() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.shop_id', true), '')::uuid $$;

-- The app role gets exactly what it needs. The ledger has no UPDATE and no DELETE.
GRANT SELECT, INSERT, UPDATE ON products, customers, sales TO munim_app;
GRANT SELECT, INSERT ON sale_items, ledger_entries, llm_calls TO munim_app;
GRANT SELECT ON products, customers, sales, sale_items, ledger_entries TO munim_reader;

ALTER TABLE products       ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales          ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_calls      ENABLE ROW LEVEL SECURITY;

-- USING = which rows you can see. WITH CHECK = which rows you can write.
CREATE POLICY one_shop ON products       USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());
CREATE POLICY one_shop ON customers      USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());
CREATE POLICY one_shop ON sales          USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());
CREATE POLICY one_shop ON sale_items     USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());
CREATE POLICY one_shop ON ledger_entries USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());
CREATE POLICY one_shop ON llm_calls      USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());

-- migrate:down

DROP POLICY one_shop ON llm_calls;
DROP POLICY one_shop ON ledger_entries;
DROP POLICY one_shop ON sale_items;
DROP POLICY one_shop ON sales;
DROP POLICY one_shop ON customers;
DROP POLICY one_shop ON products;
ALTER TABLE llm_calls      DISABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items     DISABLE ROW LEVEL SECURITY;
ALTER TABLE sales          DISABLE ROW LEVEL SECURITY;
ALTER TABLE customers      DISABLE ROW LEVEL SECURITY;
ALTER TABLE products       DISABLE ROW LEVEL SECURITY;
DROP FUNCTION current_shop();
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM munim_app, munim_reader;
REVOKE USAGE ON SCHEMA public FROM munim_app, munim_reader;
-- The two roles stay, because another database on the same server may use them.
