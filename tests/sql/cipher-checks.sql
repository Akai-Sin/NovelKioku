DO $$
DECLARE
  f oid := 'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)'::regprocedure;
  principal text;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_cipher_executor'::regrole
      AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig))
    OR NOT has_function_privilege('nk_publisher',f,'execute')
    OR has_function_privilege('nk_publisher','novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)','execute')
    OR EXISTS (SELECT FROM pg_roles WHERE rolname='nk_cipher_executor' AND (rolcanlogin OR rolbypassrls OR rolsuper))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member='nk_cipher_executor'::regrole)
    -- Match the existing PG17 role matrix. A non-superuser role creator
    -- keeps ADMIN only, without the ability to inherit or SET the role.
    OR EXISTS (SELECT FROM pg_auth_members WHERE roleid='nk_cipher_executor'::regrole
      AND NOT (member=(SELECT nspowner FROM pg_namespace WHERE nspname='nk_cipher')
        AND admin_option AND NOT inherit_option AND NOT set_option))
    OR (SELECT count(*) FROM pg_class WHERE relnamespace='nk_cipher'::regnamespace AND relkind='r'
      AND relrowsecurity AND relforcerowsecurity AND relowner<>'nk_cipher_executor'::regrole)<>2
    OR has_table_privilege('nk_cipher_executor','nk_cipher.commits','UPDATE,DELETE,TRUNCATE')
    OR has_column_privilege('nk_cipher_executor','nk_cipher.requests','fingerprint','UPDATE')
    OR has_schema_privilege('nk_cipher_executor','nk_cipher','CREATE') THEN
    RAISE EXCEPTION 'Unexpected encrypted publication privileges';
  END IF;
  FOREACH principal IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher'] LOOP
    IF (principal<>'nk_publisher' AND (has_function_privilege(principal,f,'execute')
       OR has_schema_privilege(principal,'nk_cipher','usage')))
      OR has_any_column_privilege(principal,'nk_cipher.requests','SELECT,INSERT,UPDATE')
      OR has_any_column_privilege(principal,'nk_cipher.commits','SELECT,INSERT,UPDATE')
      OR pg_has_role(principal,'nk_cipher_executor','member') THEN
      RAISE EXCEPTION 'Unexpected encrypted client grants';
    END IF;
  END LOOP;
END $$;
BEGIN;
SET LOCAL ROLE nk_publisher;
DO $$ BEGIN
  BEGIN
    PERFORM novelkioku_private.publication('head',gen_random_uuid());
    RAISE EXCEPTION 'Historical function callable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM 1 FROM nk_cipher.requests LIMIT 1;
    RAISE EXCEPTION 'Direct metadata access';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM nk_cipher.publish('head',gen_random_uuid(),NULL,NULL,NULL,NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'Unexpected access';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'CHAPTER_NOT_FOUND' THEN RAISE; END IF;
  END;
END $$;
SELECT 'FINAL_CAPABILITY_DENIALS_OK';
SELECT set_config('novelkioku.verified_owner','00000000-0000-4000-8000-000000000001',true);
COMMIT;
DO $$ BEGIN
  IF nullif(current_setting('novelkioku.verified_owner',true),'') IS NOT NULL OR current_user='nk_publisher' THEN
    RAISE EXCEPTION 'Publication context persisted';
  END IF;
END $$;
SELECT 'CIPHER_ACL_RLS_RESET_OK';
