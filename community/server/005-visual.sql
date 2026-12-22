ALTER TABLE trial_usage ADD COLUMN vision integer NOT NULL DEFAULT 0,
  ADD COLUMN drawings integer NOT NULL DEFAULT 0;

-- The private result follows its draft. Only adoption creates an upload.
CREATE TABLE visual_jobs (
  id uuid PRIMARY KEY,
  owner text NOT NULL REFERENCES readers,
  draft text NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  fingerprint text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('compare','write','draw')),
  state text NOT NULL CHECK(state IN ('running','ready','failed','dismissed')),
  details jsonb NOT NULL,
  result jsonb,
  data bytea,
  asset text REFERENCES images
);
CREATE INDEX visual_drafts ON visual_jobs(owner,draft,created_at);
CREATE UNIQUE INDEX one_visual_run ON visual_jobs(owner) WHERE state='running';
