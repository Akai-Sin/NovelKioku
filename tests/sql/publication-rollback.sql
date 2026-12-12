-- Commit only on the empty standalone database. Rehearse inside a transaction
-- on the disposable CLI stack, leaving both the schema and ledger intact.
BEGIN;
DO $$ BEGIN
  IF NOT ((current_database() = 'novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database() = 'postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR EXISTS (SELECT FROM novelkioku_private.publish_requests) THEN
    RAISE EXCEPTION 'Empty disposable test database required';
  END IF;
END $$;
DROP FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text);
DROP POLICY publication_owner ON novelkioku_private.chapters;
DROP POLICY publication_owner ON novelkioku_private.chapter_objects;
DROP POLICY publication_owner ON novelkioku_private.chapter_revisions;
DROP POLICY publication_owner ON novelkioku_private.publish_requests;
REVOKE SELECT(owner_id,chapter_id,current_revision_id), UPDATE(current_revision_id)
  ON novelkioku_private.chapters FROM nk_publication_executor;
REVOKE UPDATE(state,committed_revision_id) ON novelkioku_private.publish_requests FROM nk_publication_executor;
REVOKE SELECT, INSERT ON novelkioku_private.chapter_objects, novelkioku_private.chapter_revisions,
  novelkioku_private.publish_requests FROM nk_publication_executor;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_publisher, nk_publication_executor;
DROP ROLE nk_publisher, nk_publication_executor;
SELECT current_database() = 'novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
  \echo SUPABASE_PUBLICATION_ROLLBACK_REHEARSED
\endif
