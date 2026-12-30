-- migrate:up

-- 🔄 One row per refresh token we handed out.
-- We store only a HASH of the token, the same idea as password_hash.
CREATE TABLE refresh_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id     uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  family_id   uuid NOT NULL,                 -- all tokens born from one login
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,                   -- set when it is used once, or on logout
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

-- migrate:down

DROP TABLE refresh_tokens;
