-- A moderation appeal cannot republish a discussion withdrawn by its author.
ALTER TABLE works ADD COLUMN withdrawn_at timestamptz;
