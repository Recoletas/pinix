CREATE TABLE readers (
 id text PRIMARY KEY, name text NOT NULL, moderator boolean NOT NULL DEFAULT false,
 muted boolean NOT NULL DEFAULT false, sample boolean NOT NULL DEFAULT false,
 preferences jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX readers_name ON readers(lower(name));
CREATE TABLE works (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES readers,
 world_id text NOT NULL REFERENCES works DEFERRABLE INITIALLY DEFERRED,
 current_version text NOT NULL, featured boolean NOT NULL DEFAULT false, hidden boolean NOT NULL DEFAULT false
);
CREATE INDEX works_world ON works(world_id);
CREATE TABLE editions (
 id text PRIMARY KEY, work_id text NOT NULL REFERENCES works,
 base_snapshot_id text NOT NULL REFERENCES editions DEFERRABLE INITIALLY DEFERRED,
 parent_snapshot_id text REFERENCES editions,
 payload jsonb NOT NULL, published_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(work_id,id)
);
CREATE INDEX editions_by_work ON editions(work_id,published_at DESC);
ALTER TABLE works ADD FOREIGN KEY (id,current_version) REFERENCES editions(work_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE passages (
 edition text NOT NULL REFERENCES editions, chapter text NOT NULL,
 body text NOT NULL, PRIMARY KEY(edition, chapter)
);
CREATE FUNCTION protect_edition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Edition is immutable';
END; $$;
CREATE TRIGGER editions_no_changes BEFORE UPDATE OR DELETE ON editions FOR EACH ROW EXECUTE PROCEDURE protect_edition();
CREATE TRIGGER passages_no_changes BEFORE UPDATE OR DELETE ON passages FOR EACH ROW EXECUTE PROCEDURE protect_edition();
CREATE TABLE images (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES readers, data bytea NOT NULL,
 uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE progress (
 viewer text NOT NULL, edition text NOT NULL, chapter text NOT NULL, viewed_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(edition,chapter) REFERENCES passages,
 PRIMARY KEY(viewer,edition,chapter)
);
CREATE TABLE relations (
 owner text NOT NULL REFERENCES readers, verb text NOT NULL CHECK(verb IN ('follow','block','like','save')),
 kind text NOT NULL, target text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,verb,kind,target)
);
CREATE INDEX relations_target ON relations(target,verb);
CREATE TABLE comments (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES readers, edition text NOT NULL, chapter text NOT NULL,
 paragraph integer, reply text REFERENCES comments, quote boolean NOT NULL, body text NOT NULL, spoiler_at text NOT NULL,
 hidden boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(edition,chapter) REFERENCES passages
);
CREATE INDEX comments_thread ON comments(edition, chapter, created_at);
CREATE TABLE collections (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES readers, title text NOT NULL,
 items text[] NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, recipient text NOT NULL REFERENCES readers, actor text NOT NULL REFERENCES readers,
 kind text NOT NULL, edition text REFERENCES editions, comment text REFERENCES comments, seen boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_by_user ON messages(recipient,id DESC);
CREATE TABLE drafts (
 id text PRIMARY KEY, owner text NOT NULL REFERENCES readers, content jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1, edited_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX drafts_by_user ON drafts(owner, edited_at DESC);
CREATE TABLE cases (
 id text PRIMARY KEY, reporter text NOT NULL REFERENCES readers, target text NOT NULL REFERENCES readers,
 work_id text REFERENCES works, comment text REFERENCES comments, reason text NOT NULL, decision text NOT NULL DEFAULT 'open',
 appeal text, judge text REFERENCES readers, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE trial_usage (
 owner text NOT NULL REFERENCES readers, day date NOT NULL DEFAULT CURRENT_DATE, attempts int NOT NULL DEFAULT 0,
 free_calls int NOT NULL DEFAULT 0, PRIMARY KEY(owner,day)
);
CREATE TABLE observations (
 reader text NOT NULL REFERENCES readers, event text NOT NULL, subject text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX observations_reader ON observations(reader,created_at);
