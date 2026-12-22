-- Original files live beside, never inside, the chapter envelopes. Several
-- pending chapters of one binding may share a single physical file.
ALTER TABLE private_transfers ADD COLUMN originals text[] NOT NULL DEFAULT '{}';
CREATE TABLE private_originals (
  binding uuid NOT NULL REFERENCES private_relays ON DELETE CASCADE,
  hash text NOT NULL CHECK (hash ~ '^[0-9a-f]{64}$'),
  bytes integer NOT NULL CHECK (bytes > 0),
  mime text NOT NULL,
  ready boolean NOT NULL DEFAULT false,
  staged_until timestamptz DEFAULT now() + interval '24 hours',
  PRIMARY KEY (binding, hash)
);
CREATE INDEX private_staged_expiry ON private_originals(staged_until) WHERE staged_until IS NOT NULL;
