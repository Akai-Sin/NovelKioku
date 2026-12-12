BEGIN;
CREATE ROLE nk_reader LOGIN NOINHERIT;
GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE;
CREATE ROLE nk_server LOGIN NOINHERIT;
GRANT nk_publisher TO nk_server;
DO $$
DECLARE
  f oid := 'nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer)'::regprocedure;
  actor text;
  col record;
  allowed boolean;
  seen integer := 0;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_catalog_owner'::regrole
      AND provolatile='s' AND prorettype='text'::regtype AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig)
      AND NOT EXISTS (SELECT FROM aclexplode(proacl) WHERE grantee NOT IN
        ('nk_catalog_call'::regrole,'nk_catalog_owner'::regrole)))
    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='nk_catalog'::regnamespace)<>1
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_reader','nk_catalog_call','nk_catalog_owner')
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit
           OR rolcanlogin <> (rolname='nk_reader')))
    OR NOT pg_has_role('nk_reader','nk_catalog_call','SET')
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_reader'::regrole,'nk_catalog_call'::regrole,
      'nk_catalog_owner'::regrole) AND NOT (member='nk_reader'::regrole AND roleid='nk_catalog_call'::regrole
      AND set_option AND NOT inherit_option AND NOT admin_option))
    OR EXISTS (SELECT FROM pg_auth_members WHERE roleid IN ('nk_catalog_call'::regrole,'nk_catalog_owner'::regrole)
      AND member<>'nk_reader'::regrole AND NOT (member=(SELECT nspowner FROM pg_namespace WHERE nspname='nk_catalog')
        AND admin_option AND NOT inherit_option AND NOT set_option))
    OR (SELECT count(*) FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
      WHERE c.relnamespace='novelkioku_private'::regnamespace AND c.relname IN ('novels','volumes','chapters')
      AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner<>'nk_catalog_owner'::regrole
      AND p.polname='catalog_scope' AND p.polcmd='r' AND p.polroles=ARRAY['nk_catalog_owner'::regrole::oid]
      AND pg_get_expr(p.polqual,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%')<>3
    THEN RAISE EXCEPTION 'Catalog role or policy drift'; END IF;
  FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
      'nk_server','nk_cipher_executor','nk_publication_executor','nk_reader','nk_catalog_call','nk_catalog_owner'] LOOP
    IF has_function_privilege(actor,f,'execute')<>(actor IN ('nk_catalog_call','nk_catalog_owner'))
      OR has_schema_privilege(actor,'nk_catalog','usage')<>(actor IN ('nk_catalog_call','nk_catalog_owner'))
      OR has_schema_privilege(actor,'nk_catalog','create') THEN RAISE EXCEPTION 'Catalog capability drift'; END IF;
  END LOOP;
  FOREACH actor IN ARRAY ARRAY['nk_reader','nk_catalog_call','nk_catalog_owner'] LOOP
    IF has_schema_privilege(actor,'nk_cipher','usage,create')
      OR has_schema_privilege(actor,'novelkioku_private','create')
      OR has_function_privilege(actor,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','execute')
      OR has_function_privilege(actor,'novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)','execute')
      THEN RAISE EXCEPTION 'Publisher overlap'; END IF;
    FOR col IN SELECT c.oid,c.relname,a.attname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE c.relnamespace IN ('novelkioku_private'::regnamespace,'nk_cipher'::regnamespace)
        AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped LOOP
      allowed := actor='nk_catalog_owner' AND CASE col.relname
        WHEN 'novels' THEN col.attname IN ('owner_id','novel_id','title','source_ref')
        WHEN 'volumes' THEN col.attname IN ('owner_id','novel_id','volume_id','position','title')
        WHEN 'chapters' THEN col.attname IN ('owner_id','novel_id','volume_id','chapter_id','position','title','source_ref')
        ELSE false END;
      IF allowed THEN seen:=seen+1; END IF;
      IF has_column_privilege(actor,col.oid,col.attname,'SELECT')<>allowed
        OR has_column_privilege(actor,col.oid,col.attname,'INSERT,UPDATE,REFERENCES')
        OR has_table_privilege(actor,col.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
        THEN RAISE EXCEPTION 'Unexpected catalog column grant'; END IF;
    END LOOP;
  END LOOP;
  IF seen<>16 THEN RAISE EXCEPTION 'Projection drift'; END IF;
END $$;
SET LOCAL ROLE nk_publisher;
DO $$ BEGIN
  BEGIN
    PERFORM nk_catalog.read_page('listNovels',NULL,NULL,1,NULL,NULL);
    RAISE EXCEPTION 'Publisher read catalog';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE nk_catalog_call;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM novelkioku_private.novels;
    RAISE EXCEPTION 'Direct read';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM nk_cipher.publish('head',gen_random_uuid(),NULL,NULL,NULL,NULL,NULL,NULL,NULL);
    RAISE EXCEPTION 'Reader published';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM nk_catalog.read_page('listNovels',NULL,NULL,1,NULL,NULL);
    RAISE EXCEPTION 'Missing context admitted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'CATALOG_DENIED' THEN RAISE; END IF; END;
  PERFORM set_config('novelkioku.verified_owner','bad',true);
  BEGIN
    PERFORM nk_catalog.read_page('listNovels',NULL,NULL,1,NULL,NULL);
    RAISE EXCEPTION 'Malformed context admitted';
  EXCEPTION WHEN invalid_text_representation THEN NULL; END;
  PERFORM set_config('novelkioku.verified_owner',gen_random_uuid()::text,true);
  BEGIN
    PERFORM nk_catalog.read_page('listNovels',NULL,NULL,51,NULL,NULL);
    RAISE EXCEPTION 'Page size';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'CATALOG_QUERY' THEN RAISE; END IF; END;
  IF nk_catalog.read_page('listNovels',NULL,NULL,50,NULL,NULL)<>'[]' THEN RAISE EXCEPTION 'Scope'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
  IF nullif(current_setting('novelkioku.verified_owner',true),'') IS NOT NULL OR current_user<>session_user
    OR to_regrole('nk_reader') IS NOT NULL THEN RAISE EXCEPTION 'Catalog context leaked'; END IF;
END $$;
SELECT 'CATALOG_ACL_SCOPE_RESET_OK';
