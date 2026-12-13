DO $$
DECLARE
  f oid := 'nk_draft.manage(text,uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,bigint,bigint,text,text)'::regprocedure;
  principal text;
  rel regclass;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND provolatile='v'
    AND proowner='nk_draft_owner'::regrole AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig))
    OR NOT has_function_privilege('nk_draft_call',f,'execute')
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_draft_owner','nk_draft_call')
      AND (rolcanlogin OR rolbypassrls OR rolsuper OR rolcreaterole OR rolinherit OR rolcreatedb))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_draft_call'::regrole,'nk_draft_owner'::regrole))
    OR has_column_privilege('nk_draft_owner','novelkioku_private.chapters','title','SELECT')
    THEN RAISE EXCEPTION 'Draft definition'; END IF;
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid='nk_draft.attempts'::regclass AND relrowsecurity AND relforcerowsecurity)
    OR has_any_column_privilege('nk_draft_call','nk_draft.attempts','SELECT,UPDATE,INSERT')
    OR has_column_privilege('nk_draft_owner','nk_draft.attempts','object_id','UPDATE')
    OR has_table_privilege('nk_draft_owner','nk_draft.attempts','DELETE,TRUNCATE')
    OR has_function_privilege('nk_draft_call','nk_draft.fits(uuid,integer)','EXECUTE')
    OR has_function_privilege('nk_draft_call','nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid)','EXECUTE')
    THEN RAISE EXCEPTION 'Draft isolation'; END IF;
  FOREACH principal IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
    'nk_history_call','nk_book_call','nk_progress_call','nk_read_call','nk_catalog_call','nk_edit_call','nk_order_call'] LOOP
    IF has_function_privilege(principal,f,'execute') OR has_schema_privilege(principal,'nk_draft','USAGE')
      THEN RAISE EXCEPTION 'Unexpected reader grant'; END IF;
  END LOOP;
  FOREACH principal IN ARRAY ARRAY['nk_draft_owner','nk_draft_call'] LOOP
    IF has_schema_privilege(principal,'nk_draft','CREATE') OR
      has_function_privilege(principal,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','EXECUTE')
      THEN RAISE EXCEPTION 'Draft escalation'; END IF;
    FOREACH rel IN ARRAY ARRAY['novelkioku_private.chapters'::regclass,'nk_cipher.requests'::regclass,'nk_cipher.commits'::regclass] LOOP
      IF NOT EXISTS (SELECT FROM pg_class WHERE oid=rel AND relrowsecurity AND relforcerowsecurity)
        OR has_any_column_privilege('nk_draft_call',rel,'SELECT')
        OR has_any_column_privilege(principal,rel,'UPDATE,INSERT')
        OR has_table_privilege(principal,rel,'DELETE,TRUNCATE')
        THEN RAISE EXCEPTION 'Draft table privilege'; END IF;
    END LOOP;
  END LOOP;
END $$;
SELECT 'DRAFT_ACL_OK';
