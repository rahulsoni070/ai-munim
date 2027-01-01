-- migrate:up

-- ✋ What the AI wants to do, waiting for a person to tap Approve.
CREATE TABLE pending_actions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id    uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  steps      jsonb NOT NULL,      -- [{ tool, args }], already checked by our code
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'cancelled')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pending_actions_shop_idx ON pending_actions (shop_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON pending_actions TO munim_app;
ALTER TABLE pending_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY one_shop ON pending_actions USING (shop_id = current_shop()) WITH CHECK (shop_id = current_shop());

-- migrate:down

DROP TABLE pending_actions;
