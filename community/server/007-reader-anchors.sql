ALTER TABLE reading_positions ADD COLUMN placement text;
CREATE INDEX comments_by_chapter ON comments (chapter,edition,created_at) WHERE NOT hidden;
