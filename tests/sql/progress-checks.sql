DO $$
DECLARE f oid:='nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure;
  p text;
BEGIN
  IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=f AND prosecdef AND proowner='nk_progress_owner'::regrole
    AND 'search_path=pg_catalog, pg_temp'=ANY(proconfig))
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='nk_progress.locations'::regclass AND relrowsecurity AND relforcerowsecurity)
    OR NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='nk_progress.locations'::regclass
       AND confrelid='nk_cipher.commits'::regclass AND contype='f')
    OR EXISTS(SELECT FROM pg_roles WHERE rolname IN ('nk_progress_owner','nk_progress_call')
      AND (rolsuper OR rolbypassrls OR rolinherit OR rolcanlogin OR rolcreaterole OR rolcreatedb))
    OR EXISTS(SELECT FROM pg_auth_members WHERE member IN ('nk_progress_owner'::regrole,'nk_progress_call'::regrole))
    OR NOT has_function_privilege('nk_progress_call',f,'EXECUTE')
    OR has_column_privilege('nk_progress_owner','nk_cipher.requests','object_id','SELECT')
    OR has_schema_privilege('nk_progress_owner','nk_progress','CREATE')
    OR has_table_privilege('nk_progress_owner','nk_progress.locations','DELETE,TRUNCATE')
    THEN RAISE EXCEPTION 'Progress definition'; END IF;
  FOREACH p IN ARRAY ARRAY['anon','authenticated','authenticator','service_role','nk_read_call','nk_read_owner',
    'nk_publisher','nk_catalog_call','nk_order_call','nk_edit_call','nk_progress_call'] LOOP
    IF (p<>'nk_progress_call' AND has_function_privilege(p,f,'EXECUTE'))
      OR has_any_column_privilege(p,'nk_progress.locations','SELECT,INSERT,UPDATE')
      THEN RAISE EXCEPTION 'Progress privileges'; END IF;
  END LOOP;
END $$;
SELECT 'PROGRESS_ACL_OK';

-- Synthetic capacity exercise. No runtime credentials, objects or durable fixture.
BEGIN;
GRANT nk_progress_call TO CURRENT_USER;
DO $$
DECLARE a uuid:=gen_random_uuid();
BEGIN
  PERFORM set_config('novelkioku.verified_owner',a::text,true);
  INSERT INTO auth.users(id) VALUES(a);
  INSERT INTO novelkioku_private.novels(owner_id,novel_id,title) VALUES(a,a,'test');
  INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title) VALUES(a,a,a,1,'test');
  INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
    SELECT a,a,a,md5(a::text||i::text)::uuid,i,'test' FROM generate_series(1,65) i;
  INSERT INTO nk_cipher.requests(owner_id,chapter_id,request_id,revision,kek,mac,fingerprint,bytes)
    SELECT a,chapter_id,'test',chapter_id,1,1,repeat('a',64),85 FROM novelkioku_private.chapters WHERE owner_id=a;
  INSERT INTO nk_cipher.commits(owner_id,chapter_id,revision,seq,digest)
    SELECT a,chapter_id,revision,1,repeat('b',64) FROM nk_cipher.requests WHERE owner_id=a;
  INSERT INTO nk_progress.locations(owner_id,chapter_id,revision,row_version,byte_offset)
    SELECT a,chapter_id,chapter_id,2147483647,0 FROM novelkioku_private.chapters WHERE owner_id=a AND position<=63;
END $$;
SET LOCAL ROLE nk_progress_call;
DO $$
DECLARE a uuid:=current_setting('novelkioku.verified_owner')::uuid;
  full_id uuid:=md5(a::text||'1')::uuid;
  last_id uuid:=md5(a::text||'64')::uuid;
  extra_id uuid:=md5(a::text||'65')::uuid;
BEGIN
  IF nk_progress.locate(a,a,full_id,full_id,2147483647,0) IS DISTINCT FROM 'unchanged'
    OR nk_progress.locate(a,a,full_id,full_id,2147483647,3) IS DISTINCT FROM 'limit'
    THEN RAISE EXCEPTION 'Version cap'; END IF;
  IF nk_progress.locate(a,a,last_id,last_id,0,3) IS DISTINCT FROM 'saved' THEN RAISE EXCEPTION 'Last slot'; END IF;
  IF nk_progress.locate(a,a,extra_id,extra_id,0,0) IS DISTINCT FROM 'limit' THEN RAISE EXCEPTION 'Row cap'; END IF;
END $$;
ROLLBACK;
SELECT 'PROGRESS_CAPACITY_OK';
