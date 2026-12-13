BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR to_regrole('nk_progress_login') IS NOT NULL THEN RAISE EXCEPTION 'Disposable stack required'; END IF;
END $$;
DROP FUNCTION nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer);
DROP TABLE nk_progress.locations;
DROP SCHEMA nk_progress;
DROP POLICY progress_scope ON novelkioku_private.chapters;
DROP POLICY progress_scope ON nk_cipher.requests;
DROP POLICY progress_scope ON nk_cipher.commits;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters FROM nk_progress_owner;
REVOKE SELECT(owner_id,chapter_id,seq,revision) ON nk_cipher.commits FROM nk_progress_owner;
REVOKE SELECT(owner_id,chapter_id,revision,bytes) ON nk_cipher.requests FROM nk_progress_owner;
REVOKE USAGE ON SCHEMA novelkioku_private,nk_cipher FROM nk_progress_owner;
DROP ROLE nk_progress_call,nk_progress_owner;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
