-- migrate:up

-- 🧭 pgvector lets Postgres store "meaning" as numbers and find the nearest ones.
CREATE EXTENSION IF NOT EXISTS vector;

-- One row = one entry of the official GST list. It is the same for every shop, so no shop_id here.
CREATE TABLE gst_chunks (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source      text NOT NULL,          -- which notification
  source_url  text NOT NULL,
  page        integer NOT NULL,       -- printed page, so anyone can check
  entry_no    text NOT NULL,          -- serial number in that list
  hsn         text NOT NULL,
  content     text NOT NULL,          -- description of the goods
  gst_percent numeric(5,2) NOT NULL,  -- the exact rate. The AI never writes this number
  embed_model text NOT NULL,          -- vectors from different models can't be compared
  embedding   vector(768) NOT NULL
);

GRANT SELECT ON gst_chunks TO munim_reader;

-- About 700 rows, so Postgres can compare all of them in milliseconds.
-- With lakhs of rows, add an HNSW index here.

-- migrate:down

DROP TABLE gst_chunks;
