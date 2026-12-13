BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR to_regrole('nk_draft_login') IS NOT NULL THEN RAISE EXCEPTION 'Disposable stack required'; END IF;
END $$;
DROP FUNCTION nk_draft.manage(text,uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,bigint,bigint,text,text);
DROP TRIGGER reserve_capacity ON nk_cipher.requests;
DROP FUNCTION nk_draft.guard_capacity();
DROP FUNCTION nk_draft.fits(uuid,integer);
DROP TABLE nk_draft.attempts;
DROP SCHEMA nk_draft;
DROP POLICY draft_scope ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters FROM nk_draft_owner;
DROP POLICY draft_scope ON nk_cipher.requests;
REVOKE SELECT(owner_id,bytes) ON nk_cipher.requests FROM nk_draft_owner;
DROP POLICY draft_scope ON nk_cipher.commits;
REVOKE SELECT(owner_id,chapter_id,revision,seq) ON nk_cipher.commits FROM nk_draft_owner;
REVOKE USAGE ON SCHEMA novelkioku_private,nk_cipher FROM nk_draft_owner;
DROP ROLE nk_draft_call,nk_draft_owner;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
