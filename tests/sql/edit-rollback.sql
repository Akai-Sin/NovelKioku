BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR to_regrole('nk_catalog_writer') IS NOT NULL THEN
    RAISE EXCEPTION 'Fenced disposable stack required';
  END IF;
END $$;
DROP FUNCTION nk_edit.mutate(text,text,text,text,integer,text,text,text,text);
DROP SCHEMA nk_edit;
DROP POLICY edit_read ON novelkioku_private.novels;
DROP POLICY edit_create ON novelkioku_private.novels;
DROP POLICY edit_change ON novelkioku_private.novels;
REVOKE SELECT(owner_id,novel_id,title,source_ref), INSERT(owner_id,novel_id,title,source_ref),
  UPDATE(title,source_ref) ON novelkioku_private.novels FROM nk_edit_owner;
DROP POLICY edit_read ON novelkioku_private.volumes;
DROP POLICY edit_create ON novelkioku_private.volumes;
DROP POLICY edit_change ON novelkioku_private.volumes;
REVOKE SELECT(owner_id,novel_id,volume_id,position,title), INSERT(owner_id,novel_id,volume_id,position,title),
  UPDATE(title) ON novelkioku_private.volumes FROM nk_edit_owner;
DROP POLICY edit_read ON novelkioku_private.chapters;
DROP POLICY edit_create ON novelkioku_private.chapters;
DROP POLICY edit_change ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref), INSERT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref),
  UPDATE(title,source_ref) ON novelkioku_private.chapters FROM nk_edit_owner;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_edit_owner;
DROP ROLE nk_edit_call,nk_edit_owner;
DO $$ BEGIN
  IF to_regnamespace('nk_edit') IS NOT NULL OR to_regrole('nk_edit_call') IS NOT NULL
    OR to_regrole('nk_edit_owner') IS NOT NULL THEN RAISE EXCEPTION 'Writer remains'; END IF;
END $$;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
