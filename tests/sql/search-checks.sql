BEGIN;
CREATE ROLE nk_search_login LOGIN NOINHERIT;
GRANT nk_search_call TO nk_search_login WITH INHERIT FALSE, SET TRUE;
CREATE ROLE nk_server LOGIN NOINHERIT;
GRANT nk_publisher TO nk_server;
DO $$
DECLARE
  f oid := 'nk_search.find_titles(text,text,uuid,uuid,integer,text)'::regprocedure;
  actor text;
  col record;
  allowed boolean;
  seen integer := 0;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_search_owner'::regrole
      AND provolatile='s' AND prorettype='text'::regtype AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig)
      AND NOT EXISTS (SELECT FROM aclexplode(proacl) WHERE grantee NOT IN
        ('nk_search_call'::regrole,'nk_search_owner'::regrole)))
    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='nk_search'::regnamespace)<>1
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_search_login','nk_search_call','nk_search_owner')
      AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit
           OR rolcanlogin <> (rolname='nk_search_login')))
    OR NOT pg_has_role('nk_search_login','nk_search_call','SET')
    OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('nk_search_login'::regrole,'nk_search_call'::regrole,
      'nk_search_owner'::regrole) AND NOT (member='nk_search_login'::regrole AND roleid='nk_search_call'::regrole
      AND set_option AND NOT inherit_option AND NOT admin_option))
    OR EXISTS (SELECT FROM pg_auth_members WHERE roleid IN ('nk_search_call'::regrole,'nk_search_owner'::regrole)
      AND member<>'nk_search_login'::regrole AND NOT (member=(SELECT nspowner FROM pg_namespace WHERE nspname='nk_search')
        AND admin_option AND NOT inherit_option AND NOT set_option))
    OR (SELECT count(*) FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
      WHERE c.relnamespace='novelkioku_private'::regnamespace AND c.relname IN ('novels','volumes','chapters')
      AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner<>'nk_search_owner'::regrole
      AND p.polname='search_scope' AND p.polcmd='r' AND p.polroles=ARRAY['nk_search_owner'::regrole::oid]
      AND pg_get_expr(p.polqual,p.polrelid) LIKE '%owner_id%novelkioku.verified_owner%')<>3
    THEN RAISE EXCEPTION 'Search role or policy drift'; END IF;
  FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','nk_publisher',
      'nk_server','nk_catalog_call','nk_read_call','nk_draft_call','nk_history_call','nk_cipher_executor','nk_publication_executor','nk_search_login','nk_search_call','nk_search_owner'] LOOP
    IF has_function_privilege(actor,f,'execute')<>(actor IN ('nk_search_call','nk_search_owner'))
      OR has_schema_privilege(actor,'nk_search','usage')<>(actor IN ('nk_search_call','nk_search_owner'))
      OR has_schema_privilege(actor,'nk_search','create') THEN RAISE EXCEPTION 'Search capability drift'; END IF;
  END LOOP;
  FOREACH actor IN ARRAY ARRAY['nk_search_login','nk_search_call','nk_search_owner'] LOOP
    IF has_schema_privilege(actor,'nk_cipher','usage,create')
      OR has_schema_privilege(actor,'novelkioku_private','create')
      OR has_function_privilege(actor,'nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)','execute')
      OR has_function_privilege(actor,'novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)','execute')
      THEN RAISE EXCEPTION 'Publisher overlap'; END IF;
    FOR col IN SELECT c.oid,c.relname,a.attname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
      WHERE c.relnamespace IN ('novelkioku_private'::regnamespace,'nk_cipher'::regnamespace)
        AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped LOOP
      allowed := actor='nk_search_owner' AND CASE col.relname
        WHEN 'novels' THEN col.attname IN ('owner_id','novel_id','title')
        WHEN 'volumes' THEN col.attname IN ('owner_id','novel_id','volume_id','title')
        WHEN 'chapters' THEN col.attname IN ('owner_id','novel_id','volume_id','chapter_id','title')
        ELSE false END;
      IF allowed THEN seen:=seen+1; END IF;
      IF has_column_privilege(actor,col.oid,col.attname,'SELECT')<>allowed
        OR has_column_privilege(actor,col.oid,col.attname,'INSERT,UPDATE,REFERENCES')
        OR has_table_privilege(actor,col.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
        THEN RAISE EXCEPTION 'Unexpected catalog column grant'; END IF;
    END LOOP;
  END LOOP;
  IF seen<>12 THEN RAISE EXCEPTION 'Projection drift'; END IF;
END $$;

INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000073'),('00000000-0000-4000-8000-000000000074');
INSERT INTO novelkioku_private.novels(owner_id,novel_id,title)
 SELECT '00000000-0000-4000-8000-000000000073', lpad(to_hex(i),32,'0')::uuid,t
 FROM unnest(ARRAY['ĐÊM',normalize('Đêm 🌙',NFD),'Một đêm','dem','dem 2','3 dem',
   'ΟΣ','किताब','𐐀','İ',E'A%_\\']) WITH ORDINALITY AS names(t,i);
INSERT INTO novelkioku_private.novels(owner_id,novel_id,title) VALUES
 ('00000000-0000-4000-8000-000000000074','00000000-0000-0000-0000-000000000001','Đêm'),
 ('00000000-0000-4000-8000-000000000074','00000000-0000-0000-0000-000000000099','Đêm');
SET LOCAL ROLE nk_search_call;
DO $$ BEGIN
  BEGIN PERFORM 1 FROM novelkioku_private.novels; RAISE EXCEPTION 'Table access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM nk_search.find_titles('novel','x',NULL,NULL,1,NULL); RAISE EXCEPTION 'No scope';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SEARCH_DENIED' THEN RAISE; END IF; END;
END $$;
SET LOCAL novelkioku.verified_owner='00000000-0000-4000-8000-000000000073';
DO $$
DECLARE p jsonb; k text; x text; n uuid:='00000000-0000-0000-0000-000000000001';
BEGIN
  FOR i IN 0..5 LOOP
    p:=nk_search.find_titles('novel','đêm',NULL,NULL,1,k)::jsonb;
    IF (p#>>'{rows,0,rank}')::int IS DISTINCT FROM i OR (p#>>'{rows,0,novelId}')::uuid<>lpad(to_hex(i+1),32,'0')::uuid
      OR (p->>'next' IS NULL)<>(i=5) THEN RAISE EXCEPTION 'Search rank %',i; END IF;
    k:=p->>'next';
  END LOOP;
  FOREACH x IN ARRAY ARRAY['ος','कतब','𐐨',normalize('İ',NFD),E'%_\\','🌙'] LOOP
    p:=nk_search.find_titles('novel',x,NULL,NULL,20,NULL)::jsonb;
    IF jsonb_array_length(p->'rows') IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Literal profile'; END IF;
  END LOOP;
  IF nk_search.find_titles('volume','x',n,NULL,1,NULL)::jsonb->'rows' IS DISTINCT FROM '[]'::jsonb
    OR nk_search.find_titles('volume','x','00000000-0000-0000-0000-000000000099',NULL,1,NULL)::jsonb
      IS DISTINCT FROM '{"state":"unavailable"}'::jsonb THEN RAISE EXCEPTION 'Foreign scope'; END IF;
  FOREACH x IN ARRAY ARRAY['',chr(160),chr(769),chr(127),chr(31),chr(129760),repeat('a',129)] LOOP
    BEGIN PERFORM nk_search.find_titles('novel',x,NULL,NULL,1,NULL); RAISE EXCEPTION 'Invalid query accepted';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SEARCH_QUERY' THEN RAISE; END IF; END;
  END LOOP;
  k:=nk_search.find_titles('novel','đêm',NULL,NULL,1,NULL)::jsonb->>'next';
  BEGIN PERFORM nk_search.find_titles('novel','Đêm',NULL,NULL,1,k); RAISE EXCEPTION 'Cursor mismatch';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SEARCH_QUERY' THEN RAISE; END IF; END;
END $$;
ROLLBACK;
SELECT 'SEARCH_ACL_PROFILE_OK';
