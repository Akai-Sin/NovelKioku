BEGIN;
CREATE ROLE nk_catalog_writer LOGIN NOINHERIT;
GRANT nk_edit_call TO nk_catalog_writer WITH INHERIT FALSE, SET TRUE;
DO $$
DECLARE
  f oid := 'nk_edit.mutate(text,text,text,text,integer,text,text,text,text)'::regprocedure;
  actor text;
  col record;
  allowed boolean;
  seen integer := 0;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_edit_owner'::regrole
      AND provolatile='v' AND prorettype='text'::regtype AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig)
      AND NOT EXISTS (SELECT FROM aclexplode(proacl) WHERE grantee NOT IN
        ('nk_edit_call'::regrole,'nk_edit_owner'::regrole)))
    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='nk_edit'::regnamespace)<>1
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_catalog_writer','nk_edit_call','nk_edit_owner')
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit
           OR rolcanlogin <> (rolname='nk_catalog_writer')))
    OR NOT pg_has_role('nk_catalog_writer','nk_edit_call','SET')
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_catalog_writer'::regrole,'nk_edit_call'::regrole,
      'nk_edit_owner'::regrole) AND NOT (member='nk_catalog_writer'::regrole AND roleid='nk_edit_call'::regrole
      AND set_option AND NOT inherit_option AND NOT admin_option))
    OR EXISTS (SELECT FROM pg_auth_members WHERE roleid IN ('nk_edit_call'::regrole,'nk_edit_owner'::regrole)
      AND member<>'nk_catalog_writer'::regrole AND NOT (member=(SELECT nspowner FROM pg_namespace WHERE nspname='nk_edit')
        AND admin_option AND NOT inherit_option AND NOT set_option))
    OR (SELECT count(*) FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
      WHERE c.relnamespace='novelkioku_private'::regnamespace AND c.relname IN ('novels','volumes','chapters')
      AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner<>'nk_edit_owner'::regrole
      AND p.polroles=ARRAY['nk_edit_owner'::regrole::oid]
      AND ((p.polcmd='r' AND p.polname='edit_read') OR (p.polcmd='a' AND p.polname='edit_create')
        OR (p.polcmd='w' AND p.polname='edit_change'))
      AND (p.polcmd='a' OR pg_get_expr(p.polqual,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%')
      AND (p.polcmd='r' OR pg_get_expr(p.polwithcheck,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%'))<>9
    THEN RAISE EXCEPTION 'Writer role or policy drift'; END IF;
  FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
      'nk_cipher_executor','nk_publication_executor','nk_catalog_call','nk_catalog_owner',
      'nk_catalog_writer','nk_edit_call','nk_edit_owner'] LOOP
    IF has_function_privilege(actor,f,'execute')<>(actor IN ('nk_edit_call','nk_edit_owner'))
      OR has_schema_privilege(actor,'nk_edit','usage')<>(actor IN ('nk_edit_call','nk_edit_owner'))
      OR has_schema_privilege(actor,'nk_edit','create') THEN RAISE EXCEPTION 'Writer grant drift'; END IF;
  END LOOP;
  FOREACH actor IN ARRAY ARRAY['nk_catalog_writer','nk_edit_call','nk_edit_owner'] LOOP
    IF has_schema_privilege(actor,'nk_cipher','usage,create') OR has_schema_privilege(actor,'nk_catalog','usage,create')
      OR has_schema_privilege(actor,'novelkioku_private','create')
      OR has_function_privilege(actor,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','execute')
      OR has_function_privilege(actor,'nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer)','execute')
      OR has_function_privilege(actor,'novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)','execute')
      THEN RAISE EXCEPTION 'Capability overlap'; END IF;
    FOR col IN SELECT c.oid,c.relname,a.attname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE c.relnamespace IN ('novelkioku_private'::regnamespace,'nk_cipher'::regnamespace)
        AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped LOOP
      allowed := actor='nk_edit_owner' AND CASE col.relname
        WHEN 'novels' THEN col.attname IN ('owner_id','novel_id','title','source_ref')
        WHEN 'volumes' THEN col.attname IN ('owner_id','novel_id','volume_id','position','title')
        WHEN 'chapters' THEN col.attname IN ('owner_id','novel_id','volume_id','chapter_id','position','title','source_ref')
        ELSE false END;
      IF allowed THEN seen:=seen+1; END IF;
      IF has_column_privilege(actor,col.oid,col.attname,'SELECT')<>allowed
        OR has_column_privilege(actor,col.oid,col.attname,'INSERT')<>allowed
        OR has_column_privilege(actor,col.oid,col.attname,'UPDATE')<>(allowed AND col.attname IN ('title','source_ref'))
        OR has_column_privilege(actor,col.oid,col.attname,'REFERENCES')
        OR has_table_privilege(actor,col.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,MAINTAIN')
        THEN RAISE EXCEPTION 'Writer column drift'; END IF;
    END LOOP;
  END LOOP;
  IF seen<>16 THEN RAISE EXCEPTION 'Projection drift'; END IF;
END $$;
SET LOCAL SESSION AUTHORIZATION nk_catalog_writer;
SET LOCAL ROLE nk_edit_call;
DO $$
DECLARE
  id text := gen_random_uuid()::text;
  bad text;
BEGIN
  FOREACH bad IN ARRAY ARRAY['','invalid'] LOOP
    IF bad<>'' THEN PERFORM set_config('novelkioku.verified_owner',bad,true); END IF;
    BEGIN
      PERFORM nk_edit.mutate('createNovel',id,NULL,NULL,NULL,'x',NULL,NULL,NULL);
      RAISE EXCEPTION 'Context accepted';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'EDIT_DENIED' THEN RAISE; END IF; END;
  END LOOP;
  PERFORM set_config('novelkioku.verified_owner',id,true);
  FOREACH bad IN ARRAY ARRAY['',U&'\0009\00A0\3000\FEFF',repeat('x',513)] LOOP
    IF nk_edit.mutate('createNovel',id,NULL,NULL,NULL,bad,NULL,NULL,NULL)<>'invalid'
      THEN RAISE EXCEPTION 'Invalid title'; END IF;
  END LOOP;
  IF nk_edit.mutate('createNovel',id,NULL,NULL,NULL,'x',repeat('🌙',513),NULL,NULL)<>'invalid'
    OR nk_edit.mutate('createNovel',id,NULL,NULL,NULL,'x',U&'\3000',NULL,NULL)<>'invalid'
    OR nk_edit.mutate('createNovel',upper(id)||'X',NULL,NULL,NULL,'x',NULL,NULL,NULL)<>'invalid'
    OR nk_edit.mutate('createVolume',id,id,NULL,0,'x',NULL,NULL,NULL)<>'invalid'
    OR nk_edit.mutate('editVolume',id,id,NULL,NULL,'x','x','x',NULL)<>'invalid'
    OR nk_edit.mutate('editChapter',id,id,id,1,'x',NULL,'y',NULL)<>'invalid'
    OR nk_edit.mutate('deleteNovel',id,NULL,NULL,NULL,'x',NULL,NULL,NULL)<>'invalid'
    OR nk_edit.mutate('editNovel',id,NULL,NULL,NULL,'x',NULL,'y',NULL)<>'missing'
    THEN RAISE EXCEPTION 'Writer validation'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
  IF current_user<>session_user OR to_regrole('nk_catalog_writer') IS NOT NULL
     OR nullif(current_setting('novelkioku.verified_owner',true),'') IS NOT NULL THEN
    RAISE EXCEPTION 'Writer state leaked'; END IF;
END $$;
SELECT 'CATALOG_WRITE_ACL_RESET_OK';
