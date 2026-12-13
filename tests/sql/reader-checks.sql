DO $$
DECLARE
  f oid := 'nk_read.chapter_head(uuid,uuid,uuid)'::regprocedure;
  principal text;
  rel regclass;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND provolatile='s'
    AND proowner='nk_read_owner'::regrole AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig))
    OR NOT has_function_privilege('nk_read_call',f,'execute')
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_read_owner','nk_read_call')
      AND (rolcanlogin OR rolbypassrls OR rolsuper OR rolcreaterole OR rolinherit OR rolcreatedb))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_read_call'::regrole,'nk_read_owner'::regrole))
    OR has_column_privilege('nk_read_owner','novelkioku_private.chapters','title','SELECT')
    THEN RAISE EXCEPTION 'Reader definition'; END IF;
  FOREACH principal IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
    'nk_catalog_call','nk_edit_call','nk_order_call'] LOOP
    IF has_function_privilege(principal,f,'execute') OR has_schema_privilege(principal,'nk_read','USAGE')
      THEN RAISE EXCEPTION 'Unexpected reader grant'; END IF;
  END LOOP;
  FOREACH principal IN ARRAY ARRAY['nk_read_owner','nk_read_call'] LOOP
    IF has_schema_privilege(principal,'nk_read','CREATE') OR
      has_function_privilege(principal,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','EXECUTE')
      THEN RAISE EXCEPTION 'Reader escalation'; END IF;
    FOREACH rel IN ARRAY ARRAY['novelkioku_private.chapters'::regclass,'nk_cipher.requests'::regclass,'nk_cipher.commits'::regclass] LOOP
      IF NOT EXISTS (SELECT FROM pg_class WHERE oid=rel AND relrowsecurity AND relforcerowsecurity)
        OR has_any_column_privilege('nk_read_call',rel,'SELECT')
        OR has_any_column_privilege(principal,rel,'UPDATE,INSERT')
        OR has_table_privilege(principal,rel,'DELETE,TRUNCATE')
        THEN RAISE EXCEPTION 'Reader table privilege'; END IF;
    END LOOP;
  END LOOP;
END $$;
SELECT 'READER_ACL_OK';
