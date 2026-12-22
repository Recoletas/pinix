-- Only opaque identities, ordering and delivery receipts belong to the community DB.
CREATE TABLE private_relays (
  id uuid PRIMARY KEY,
  owner text NOT NULL REFERENCES readers,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX private_relays_owner ON private_relays(owner) WHERE closed_at IS NULL;

CREATE TABLE private_transfers (
  seq bigserial PRIMARY KEY,
  binding uuid NOT NULL REFERENCES private_relays ON DELETE CASCADE,
  id uuid NOT NULL,
  chapter uuid NOT NULL,
  sender text NOT NULL CHECK (sender IN ('desktop','phone')),
  base uuid,
  preceding uuid,
  digest text NOT NULL,
  bytes integer NOT NULL CHECK (bytes > 0),
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','received','expired')),
  UNIQUE (binding,id)
);
CREATE UNIQUE INDEX private_pending_chapter ON private_transfers(binding,chapter) WHERE status='pending';
CREATE INDEX private_expiry ON private_transfers(expires_at) WHERE status='pending';
