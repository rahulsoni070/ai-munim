-- migrate:up

-- 🪟 Simple windows (views) for questions like "is hafte kya bika?".
-- The AI may read ONLY these views. They use rupees and easy names,
-- hide phone numbers and ids, and leave out cancelled sales.
CREATE SCHEMA ask;
GRANT USAGE ON SCHEMA ask TO munim_reader;

-- security_invoker = the reader's own rights are used, so Row Level Security still applies.
CREATE VIEW ask.sales WITH (security_invoker = true) AS
  SELECT s.id::text AS bill_id,
         (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date AS sold_on,
         extract(hour FROM s.sold_at AT TIME ZONE 'Asia/Kolkata')::int AS sold_hour,
         c.name AS customer,
         s.payment_mode,
         (s.total_paise / 100.0)::numeric(12,2) AS total_rupees
    FROM public.sales s
    LEFT JOIN public.customers c ON c.id = s.customer_id
   WHERE s.cancelled_at IS NULL;

CREATE VIEW ask.sale_items WITH (security_invoker = true) AS
  SELECT s.id::text AS bill_id,
         (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date AS sold_on,
         i.name AS item,
         i.qty,
         (i.line_total_paise / 100.0)::numeric(12,2) AS amount_rupees
    FROM public.sale_items i
    JOIN public.sales s ON s.id = i.sale_id
   WHERE s.cancelled_at IS NULL;

CREATE VIEW ask.udhaar WITH (security_invoker = true) AS
  SELECT c.name AS customer,
         (SUM(l.amount_paise) / 100.0)::numeric(12,2) AS balance_rupees,
         max((l.created_at AT TIME ZONE 'Asia/Kolkata')::date) FILTER (WHERE l.kind = 'payment') AS last_paid_on
    FROM public.customers c
    JOIN public.ledger_entries l ON l.customer_id = c.id
   GROUP BY c.id, c.name;

CREATE VIEW ask.payments WITH (security_invoker = true) AS
  SELECT c.name AS customer,
         (l.created_at AT TIME ZONE 'Asia/Kolkata')::date AS paid_on,
         (-l.amount_paise / 100.0)::numeric(12,2) AS amount_rupees
    FROM public.ledger_entries l
    JOIN public.customers c ON c.id = l.customer_id
   WHERE l.kind = 'payment';

CREATE VIEW ask.items WITH (security_invoker = true) AS
  SELECT name AS item,
         (price_paise / 100.0)::numeric(12,2) AS price_rupees,
         stock_qty,
         low_stock_at
    FROM public.products;

GRANT SELECT ON ALL TABLES IN SCHEMA ask TO munim_reader;

-- migrate:down

DROP SCHEMA ask CASCADE;
