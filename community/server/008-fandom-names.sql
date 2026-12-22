-- Only a spelling registry. Discovery is projected from accessible editions.
CREATE TABLE fandom_names (
  identity text PRIMARY KEY,
  name text NOT NULL
);
