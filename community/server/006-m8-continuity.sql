ALTER TABLE drafts ADD COLUMN IF NOT EXISTS mutation_id text;
ALTER TABLE drafts ADD COLUMN IF NOT EXISTS content_hash text;

CREATE TABLE IF NOT EXISTS reading_positions (
 viewer text NOT NULL,
 work_id text NOT NULL REFERENCES works,
 edition text NOT NULL,
 chapter text NOT NULL,
 paragraph integer,
 ratio real,
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(edition, chapter) REFERENCES passages,
 PRIMARY KEY(viewer, work_id)
);
CREATE INDEX IF NOT EXISTS reading_positions_viewer ON reading_positions(viewer, updated_at DESC);
