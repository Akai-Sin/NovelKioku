BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR to_regrole('nk_history_login') IS NOT NULL THEN RAISE EXCEPTION 'Disposable stack required'; END IF;
END $$;
DROP FUNCTION nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid);
DROP SCHEMA nk_history;
DROP POLICY history_scope ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters FROM nk_history_owner;
DROP POLICY history_scope ON nk_cipher.requests;
REVOKE SELECT(owner_id,chapter_id,revision,object_id,request_id,parent,kek,mac,fingerprint,format,bytes,conflict) ON nk_cipher.requests FROM nk_history_owner;
DROP POLICY history_scope ON nk_cipher.commits;
REVOKE SELECT(owner_id,chapter_id,revision,seq,digest) ON nk_cipher.commits FROM nk_history_owner;
REVOKE USAGE ON SCHEMA novelkioku_private,nk_cipher FROM nk_history_owner;
DROP ROLE nk_history_call,nk_history_owner;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
