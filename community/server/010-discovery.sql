-- Scope a name by existing fandom identity or by its original world. An alias
-- changes the discovery projection only. Published text and local lore stay intact.
CREATE TABLE public_entities (
 id text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('person','theme')),
 name text NOT NULL, fandom text REFERENCES fandom_names(identity), world text REFERENCES works(id),
 canonical text REFERENCES public_entities(id),
 CHECK (canonical IS NULL OR canonical <> id),
 CHECK (CASE WHEN kind='theme' THEN num_nonnulls(fandom,world)=0 ELSE num_nonnulls(fandom,world)=1 END)
);
CREATE INDEX public_aliases ON public_entities(canonical) WHERE canonical IS NOT NULL;

-- One confirmed preview can be retried after an interrupted response.
CREATE TABLE publication_receipts (
 owner text NOT NULL REFERENCES readers, request text NOT NULL,
 digest text NOT NULL, edition text UNIQUE NOT NULL REFERENCES editions,
 PRIMARY KEY(owner,request)
);

-- Participant slots address the people in this particular edition, even if an
-- alias is reclassified. No unqualified name joins across circles.
CREATE TABLE work_entities (
 edition text NOT NULL REFERENCES editions, slot smallint NOT NULL,
 entity text REFERENCES public_entities, object_id text,
 role text CHECK(role IN ('lead','support','cameo')),
 participants smallint[], relation_kind text, directed boolean,
 reveal_at text, FOREIGN KEY (edition,reveal_at) REFERENCES passages,
 PRIMARY KEY(edition,slot),
 CHECK ((entity IS NOT NULL AND participants IS NULL AND relation_kind IS NULL AND directed IS NULL)
 OR (entity IS NULL AND role IS NULL AND participants IS NOT NULL AND cardinality(participants)>=2
 AND relation_kind IS NOT NULL AND directed IS NOT NULL))
);
CREATE INDEX entity_works ON work_entities(entity,edition);

-- Only a response to a concrete passage or plate gets a plot link.
CREATE TABLE plot_links (
 edition text PRIMARY KEY REFERENCES editions, origin text NOT NULL REFERENCES editions,
 reveal_at text NOT NULL, FOREIGN KEY(origin,reveal_at) REFERENCES passages,
 paragraph integer CHECK(paragraph>=0),
 kind text NOT NULL CHECK(kind IN ('continuation','parallel_pov','divergence','scene_art','analysis'))
);
CREATE INDEX plot_origin ON plot_links(origin,reveal_at);
INSERT INTO plot_links(edition,origin,reveal_at,paragraph,kind)
 SELECT e.id,e.parent_snapshot_id,p.chapter,(e.payload#>>'{parent,paragraph}')::integer,
 CASE WHEN e.payload->>'kind' IN ('comic','illustration') THEN 'scene_art'
 WHEN e.payload->>'kind'='analysis' THEN 'analysis'
 WHEN e.payload->>'mode'='viewpoint' THEN 'parallel_pov'
 WHEN e.payload->>'mode'='alternative' THEN 'divergence' ELSE 'continuation' END
 FROM editions e JOIN passages p ON p.edition=e.parent_snapshot_id AND p.chapter=e.payload#>>'{parent,chapter}'
 WHERE e.payload->>'kind' IN ('side_story','fanfic_serial','comic','illustration','analysis')
 AND (e.payload#>>'{parent,paragraph}' IS NOT NULL OR e.payload#>>'{parent,placement}' IS NOT NULL);
