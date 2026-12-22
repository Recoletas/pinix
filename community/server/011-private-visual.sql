-- A private scene has no server draft. Its scope is opaque and local to an account.
ALTER TABLE visual_jobs
  ALTER COLUMN draft DROP NOT NULL,
  ADD COLUMN scene text,
  ADD CONSTRAINT visual_one_origin CHECK (num_nonnulls(draft, scene) = 1),
  ADD CONSTRAINT visual_private_output CHECK (scene IS NULL OR asset IS NULL);

CREATE INDEX visual_scenes ON visual_jobs(owner,scene,created_at) WHERE scene IS NOT NULL;
CREATE INDEX visual_scene_expiry ON visual_jobs(created_at) WHERE scene IS NOT NULL;
