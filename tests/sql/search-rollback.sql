BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR EXISTS (SELECT FROM pg_roles WHERE rolname='nk_search_login') THEN
    RAISE EXCEPTION 'Fenced disposable stack required';
  END IF;
END $$;
DROP FUNCTION nk_search.find_titles(text,text,uuid,uuid,integer,text);
DROP SCHEMA nk_search;
DROP POLICY search_scope ON novelkioku_private.novels;
DROP POLICY search_scope ON novelkioku_private.volumes;
DROP POLICY search_scope ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,novel_id,title) ON novelkioku_private.novels FROM nk_search_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,title) ON novelkioku_private.volumes FROM nk_search_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,title)
  ON novelkioku_private.chapters FROM nk_search_owner;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_search_owner;
DROP ROLE nk_search_call, nk_search_owner;
DO $$ BEGIN
  IF to_regnamespace('nk_search') IS NOT NULL OR to_regrole('nk_search_call') IS NOT NULL
     OR to_regrole('nk_search_owner') IS NOT NULL THEN RAISE EXCEPTION 'Search remains'; END IF;
END $$;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
