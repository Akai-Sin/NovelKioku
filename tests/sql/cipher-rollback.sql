BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR EXISTS (SELECT FROM nk_cipher.requests) THEN RAISE EXCEPTION 'Empty disposable stack required'; END IF;
END $$;
DROP FUNCTION nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text);
DROP TABLE nk_cipher.requests,nk_cipher.commits;
DROP SCHEMA nk_cipher;
DROP POLICY cipher_scope ON novelkioku_private.chapters;
REVOKE SELECT(owner_id,chapter_id,current_revision_id) ON novelkioku_private.chapters FROM nk_cipher_executor;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_cipher_executor;
DROP ROLE nk_cipher_executor;
GRANT nk_publication_executor TO CURRENT_USER;
GRANT EXECUTE ON FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text) TO nk_publisher;
REVOKE nk_publication_executor FROM CURRENT_USER;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
