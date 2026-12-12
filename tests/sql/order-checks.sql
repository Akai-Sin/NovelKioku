BEGIN;
CREATE ROLE nk_organizer LOGIN NOINHERIT;
GRANT nk_order_call TO nk_organizer WITH INHERIT FALSE, SET TRUE;
DO $$
DECLARE
  f oid := 'nk_order.arrange(text,text,text,text)'::regprocedure;
  actor text;
  col record;
  allowed boolean;
  seen integer := 0;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_order_owner'::regrole
      AND provolatile='v' AND prorettype='text'::regtype AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig)
      AND NOT EXISTS (SELECT FROM aclexplode(proacl) WHERE grantee NOT IN
        ('nk_order_call'::regrole,'nk_order_owner'::regrole)))
    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='nk_order'::regnamespace)<>2
    OR (SELECT count(*) FROM pg_trigger WHERE tgfoid='nk_order.lock_parent()'::regprocedure
      AND tgname='order_insert' AND tgenabled='O' AND tgtype=7
      AND tgrelid IN ('novelkioku_private.volumes'::regclass,'novelkioku_private.chapters'::regclass))<>2
    OR NOT EXISTS (SELECT FROM pg_proc WHERE oid='nk_order.lock_parent()'::regprocedure AND NOT prosecdef
      AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig))
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_organizer','nk_order_call','nk_order_owner')
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit
           OR rolcanlogin <> (rolname='nk_organizer')))
    OR NOT pg_has_role('nk_organizer','nk_order_call','SET')
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_organizer'::regrole,'nk_order_call'::regrole,
      'nk_order_owner'::regrole) AND NOT (member='nk_organizer'::regrole AND roleid='nk_order_call'::regrole
      AND set_option AND NOT inherit_option AND NOT admin_option))
    OR EXISTS (SELECT FROM pg_auth_members WHERE roleid IN ('nk_order_call'::regrole,'nk_order_owner'::regrole)
      AND member<>'nk_organizer'::regrole AND NOT (member=(SELECT nspowner FROM pg_namespace WHERE nspname='nk_order')
        AND admin_option AND NOT inherit_option AND NOT set_option))
    OR (SELECT count(*) FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
      WHERE c.relnamespace='novelkioku_private'::regnamespace AND c.relname IN ('novels','volumes','chapters')
      AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner<>'nk_order_owner'::regrole
      AND p.polroles=ARRAY['nk_order_owner'::regrole::oid]
      AND ((p.polcmd='r' AND p.polname='order_read') OR (p.polcmd='a' AND p.polname='order_default')
        OR (p.polcmd='w' AND p.polname='order_slot'))
      AND (p.polcmd='a' OR pg_get_expr(p.polqual,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%')
      AND (p.polcmd='r' OR pg_get_expr(p.polwithcheck,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%'))<>6
    THEN RAISE EXCEPTION 'Organizer role or policy drift'; END IF;
  FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
      'nk_cipher_executor','nk_publication_executor','nk_catalog_call','nk_catalog_owner','nk_edit_owner','nk_edit_call',
      'nk_organizer','nk_order_call','nk_order_owner'] LOOP
    IF has_function_privilege(actor,'nk_order.lock_parent()','execute')
      OR has_function_privilege(actor,f,'execute')<>(actor IN ('nk_order_call','nk_order_owner'))
      OR has_schema_privilege(actor,'nk_order','usage')<>(actor IN ('nk_order_call','nk_order_owner'))
      OR has_schema_privilege(actor,'nk_order','create') THEN RAISE EXCEPTION 'Organizer grant drift'; END IF;
  END LOOP;
  FOREACH actor IN ARRAY ARRAY['nk_organizer','nk_order_call','nk_order_owner'] LOOP
    IF has_schema_privilege(actor,'nk_edit','usage,create')
      OR has_function_privilege(actor,'nk_edit.mutate(text,text,text,text,integer,text,text,text,text)','execute')
      OR has_schema_privilege(actor,'nk_cipher','usage,create') OR has_schema_privilege(actor,'nk_catalog','usage,create')
      OR has_schema_privilege(actor,'novelkioku_private','create')
      OR has_function_privilege(actor,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','execute')
      OR has_function_privilege(actor,'nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer)','execute')
      OR has_function_privilege(actor,'novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)','execute')
      THEN RAISE EXCEPTION 'Capability overlap'; END IF;
    FOR col IN SELECT c.oid,c.relname,a.attname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE c.relnamespace IN ('novelkioku_private'::regnamespace,'nk_cipher'::regnamespace)
        AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped LOOP
      allowed := actor='nk_order_owner' AND CASE col.relname
        WHEN 'novels' THEN col.attname IN ('owner_id','novel_id')
        WHEN 'volumes' THEN col.attname IN ('owner_id','novel_id','volume_id','position','title')
        WHEN 'chapters' THEN col.attname IN ('owner_id','novel_id','volume_id','chapter_id','position')
        ELSE false END;
      IF allowed THEN seen:=seen+1; END IF;
      IF has_column_privilege(actor,col.oid,col.attname,'SELECT')<>allowed
        OR has_column_privilege(actor,col.oid,col.attname,'INSERT')<>(allowed AND col.relname='volumes')
        OR has_column_privilege(actor,col.oid,col.attname,'UPDATE')<>(allowed AND col.attname='position')
        OR has_column_privilege(actor,col.oid,col.attname,'REFERENCES')
        OR has_table_privilege(actor,col.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,MAINTAIN')
        THEN RAISE EXCEPTION 'Organizer column drift'; END IF;
    END LOOP;
  END LOOP;
  IF seen<>12 THEN RAISE EXCEPTION 'Projection drift'; END IF;
END $$;
SET LOCAL SESSION AUTHORIZATION nk_organizer;
SET LOCAL ROLE nk_order_call;
DO $$
DECLARE
  id text := gen_random_uuid()::text;
  bad text;
BEGIN
  FOREACH bad IN ARRAY ARRAY['','invalid'] LOOP
    IF bad<>'' THEN PERFORM set_config('novelkioku.verified_owner',bad,true); END IF;
    BEGIN
      PERFORM nk_order.arrange('ensureDefaultVolume',id,id,'[]');
      RAISE EXCEPTION 'Context accepted';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'ORDER_DENIED' THEN RAISE; END IF; END;
  END LOOP;
  PERFORM set_config('novelkioku.verified_owner',id,true);
  FOREACH bad IN ARRAY ARRAY['','null','{}','[]','[{}]',repeat('x',8193),
    json_build_array(json_build_object('id',id,'expected',1,'position',2147483648))::text,
    json_build_array(json_build_object('id',id,'expected',0,'position',1))::text,
    json_build_array(json_build_object('id',id,'expected',1,'position',1,'title','x'))::text] LOOP
    IF nk_order.arrange('orderVolumes',id,NULL,bad)<>'invalid' THEN RAISE EXCEPTION 'Invalid order'; END IF;
  END LOOP;
  IF nk_order.arrange('ensureDefaultVolume',id,id,'[]')<>'missing'
    OR nk_order.arrange('deleteVolume',id,id,'[]')<>'invalid' THEN RAISE EXCEPTION 'Scope'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
  IF current_user<>session_user OR to_regrole('nk_organizer') IS NOT NULL
     OR nullif(current_setting('novelkioku.verified_owner',true),'') IS NOT NULL THEN
    RAISE EXCEPTION 'Organizer state leaked'; END IF;
END $$;
SELECT 'CATALOG_ORDER_ACL_RESET_OK';
