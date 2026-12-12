BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR EXISTS (SELECT FROM pg_roles WHERE rolname='nk_reader') THEN
    RAISE EXCEPTION 'Fenced disposable stack required';
  END IF;
END $$;
DROP FUNCTION nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer);
DROP SCHEMA nk_catalog;
ALTER TABLE novelkioku_private.novels NO FORCE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.volumes NO FORCE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.chapters NO FORCE ROW LEVEL SECURITY;
DROP POLICY catalog_scope ON novelkioku_private.novels;
DROP POLICY catalog_scope ON novelkioku_private.volumes;
DROP POLICY catalog_scope ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,novel_id,title,source_ref) ON novelkioku_private.novels FROM nk_catalog_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,position,title) ON novelkioku_private.volumes FROM nk_catalog_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref)
  ON novelkioku_private.chapters FROM nk_catalog_owner;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_catalog_owner;
DROP ROLE nk_catalog_call, nk_catalog_owner;
DO $$ BEGIN
  IF to_regnamespace('nk_catalog') IS NOT NULL OR to_regrole('nk_catalog_call') IS NOT NULL
     OR to_regrole('nk_catalog_owner') IS NOT NULL THEN RAISE EXCEPTION 'Catalog remains'; END IF;
END $$;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
