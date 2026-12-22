CREATE TABLE adoptions (
  edition text NOT NULL REFERENCES editions,
  line integer NOT NULL CHECK (line >= 0),
  owner text NOT NULL REFERENCES readers,
  adopted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (edition,line)
);
CREATE UNIQUE INDEX adoption_receipt ON messages(recipient,edition,actor) WHERE kind = 'adopt';
