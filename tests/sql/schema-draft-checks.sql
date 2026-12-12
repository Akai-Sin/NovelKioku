-- All fixtures and temporary grants roll back. No provider connection.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'novelkioku_schema_test'
    AND NOT (current_database() = 'postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL)
  THEN RAISE EXCEPTION 'Wrong database'; END IF;
END $$;
SET LOCAL search_path = novelkioku_private, pg_catalog;

CREATE FUNCTION pg_temp.expect_error(statement text, expected_state text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE actual_state text;
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE;
    IF actual_state = expected_state THEN RETURN; END IF;
    RAISE;
  END;
  RAISE EXCEPTION 'Expected SQLSTATE % but statement succeeded: %', expected_state, statement;
END $$;

-- Test IDs are fixed, synthetic UUIDs; no actual story text.
INSERT INTO novels(owner_id, novel_id, title, source_ref) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','Dữ liệu mẫu','fixture-novel'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010','Dữ liệu mẫu','fixture-novel');
INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
 SELECT owner_id,novel_id,'00000000-0000-4000-8000-000000000020',1,'Tập mẫu' FROM novels;
INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
 SELECT owner_id,novel_id,volume_id,'00000000-0000-4000-8000-000000000030',1,'Chương mẫu' FROM volumes;
INSERT INTO chapter_objects(owner_id,chapter_id,object_id,object_key,byte_length,sha256,format)
 VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030',
 '00000000-0000-4000-8000-000000000040','revisions/00000000-0000-4000-8000-000000000040',0,repeat('a',64),'text/plain; charset=utf-8');
INSERT INTO chapter_revisions(owner_id,chapter_id,revision_id,object_id,sequence_number)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000050',object_id,1 FROM chapter_objects;
UPDATE chapters SET current_revision_id='00000000-0000-4000-8000-000000000050'
 WHERE owner_id='00000000-0000-4000-8000-000000000001';
INSERT INTO publish_requests(owner_id,chapter_id,request_id,reserved_revision_id,object_id,committed_revision_id,state)
 SELECT owner_id,chapter_id,'request-1',revision_id,object_id,revision_id,'committed' FROM chapter_revisions;
INSERT INTO draft_objects(owner_id,chapter_id,object_id,object_key,byte_length,sha256,format)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000060',
 'drafts/00000000-0000-4000-8000-000000000060',0,repeat('b',64),'text/plain; charset=utf-8' FROM chapter_revisions;
INSERT INTO drafts(owner_id,chapter_id,draft_id,base_revision_id,object_id,version,state)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000070',
 '00000000-0000-4000-8000-000000000050',object_id,1,'active' FROM draft_objects;
INSERT INTO cover_objects(owner_id,novel_id,object_id,object_key,byte_length,sha256,media_type,width_px,height_px)
 SELECT owner_id,novel_id,'00000000-0000-4000-8000-000000000080',
 'covers/00000000-0000-4000-8000-000000000080',1,repeat('c',64),'image/png',1,1
 FROM novels WHERE owner_id='00000000-0000-4000-8000-000000000001';
UPDATE novels SET cover_object_id='00000000-0000-4000-8000-000000000080'
 WHERE owner_id='00000000-0000-4000-8000-000000000001';
INSERT INTO reading_progress(owner_id,chapter_id,revision_id,locator_version,byte_offset,version)
 SELECT owner_id,chapter_id,revision_id,1,0,1 FROM chapter_revisions;
INSERT INTO bookmarks(owner_id,chapter_id,bookmark_id,revision_id,locator_version,byte_offset)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000090',revision_id,1,0 FROM chapter_revisions;

-- Exact SQLSTATE assertions: fail if an invalid write succeeds or fails for the wrong reason.
SELECT pg_temp.expect_error($q$INSERT INTO novels(owner_id,novel_id,title,source_ref)
 SELECT owner_id,'00000000-0000-4000-8000-000000000011',title,source_ref
 FROM novels WHERE owner_id='00000000-0000-4000-8000-000000000001'$q$,'23505');
SELECT pg_temp.expect_error($q$UPDATE volumes SET position=0$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE chapters SET current_revision_id='00000000-0000-4000-8000-000000000050'
 WHERE owner_id='00000000-0000-4000-8000-000000000002'$q$,'23503');
SELECT pg_temp.expect_error($q$UPDATE chapter_objects SET object_key='invalid'$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE chapter_objects SET byte_length=2097153$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE chapter_revisions SET parent_revision_id=revision_id$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE publish_requests SET state='pending'$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE publish_requests SET committed_revision_id=NULL$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE draft_objects SET object_key='invalid'$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE drafts SET version=0$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE drafts SET state='invalid'$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE novels SET cover_object_id='00000000-0000-4000-8000-000000000080'
 WHERE owner_id='00000000-0000-4000-8000-000000000002'$q$,'23503');
SELECT pg_temp.expect_error($q$UPDATE cover_objects SET width_px=4096,height_px=4096$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE reading_progress SET byte_offset=-1$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE bookmarks SET locator_version=2$q$,'23514');
SELECT pg_temp.expect_error($q$INSERT INTO bookmarks(owner_id,chapter_id,bookmark_id,revision_id,locator_version,byte_offset)
 SELECT '00000000-0000-4000-8000-000000000002',chapter_id,bookmark_id,revision_id,locator_version,byte_offset FROM bookmarks$q$,'23503');

-- UTF-8 byte budget for indexed provenance. A 2048-byte value is accepted.
UPDATE novels SET source_ref=repeat('ệ',682)||'ab';
UPDATE chapters SET source_ref=repeat('ệ',682)||'ab';
SELECT pg_temp.expect_error($q$UPDATE novels SET source_ref=repeat('ệ',683)$q$,'23514');
SELECT pg_temp.expect_error($q$UPDATE chapters SET source_ref=repeat('ệ',683)$q$,'23514');

-- Valid linear revision history, including a restore-as-new reference.
-- Object identity remains independent of revision identity.
SELECT pg_temp.expect_error($q$INSERT INTO chapter_revisions
 (owner_id,chapter_id,revision_id,object_id,parent_revision_id,sequence_number)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000051',object_id,revision_id,3
 FROM chapter_revisions WHERE sequence_number=1$q$,'23503');

INSERT INTO chapter_revisions(owner_id,chapter_id,revision_id,object_id,parent_revision_id,sequence_number)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000051',object_id,revision_id,2
 FROM chapter_revisions WHERE sequence_number=1;
SELECT pg_temp.expect_error($q$INSERT INTO chapter_revisions
 (owner_id,chapter_id,revision_id,object_id,parent_revision_id,sequence_number)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000052',object_id,revision_id,3
 FROM chapter_revisions WHERE sequence_number=1$q$,'23503');
INSERT INTO chapter_revisions(owner_id,chapter_id,revision_id,object_id,parent_revision_id,sequence_number)
 SELECT owner_id,chapter_id,'00000000-0000-4000-8000-000000000052',object_id,revision_id,3
 FROM chapter_revisions WHERE sequence_number=2;
DO $lineage$ BEGIN
  IF (SELECT count(*) FROM chapter_revisions WHERE parent_sequence_number = sequence_number - 1) <> 2
  THEN RAISE EXCEPTION 'Invalid generated predecessor ordinal'; END IF;
END $lineage$;
UPDATE chapters SET current_revision_id='00000000-0000-4000-8000-000000000052'
 WHERE owner_id='00000000-0000-4000-8000-000000000001';

-- Only the private, non-login publication capability is allowed.
DO $rpc_boundary$
DECLARE
  routine oid := 'novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)'::regprocedure;
  client text;
BEGIN
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace='novelkioku_private'::regnamespace) <> 1
    OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid=routine AND prosecdef
        AND proowner='nk_publication_executor'::regrole
        AND proconfig=ARRAY['search_path=pg_catalog, pg_temp']
    ) OR NOT has_function_privilege('nk_publisher',routine,'EXECUTE')
    OR EXISTS (
      SELECT FROM pg_roles WHERE rolname IN ('nk_publisher','nk_publication_executor')
        AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole
             OR has_schema_privilege(rolname,'novelkioku_private','CREATE'))
  ) THEN
    RAISE EXCEPTION 'Unexpected private routine or owner authority';
  END IF;
  FOREACH client IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_function_privilege(client,routine,'EXECUTE')
      OR pg_has_role(client,'nk_publisher','MEMBER')
      OR pg_has_role(client,'nk_publication_executor','MEMBER') THEN
      RAISE EXCEPTION 'Publication capability leaked to %',client;
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='novelkioku_private' AND c.relkind IN ('v','m','f')
  ) THEN
    RAISE EXCEPTION 'Unexpected view or foreign table in initial metadata schema';
  END IF;
END $rpc_boundary$;

-- All eleven tables must be protected; API roles have neither schema nor table access.
DO $$
DECLARE tbl record; role_name text; privilege_name text; checked integer := 0;
BEGIN
  FOR tbl IN SELECT c.oid,c.relname,c.relrowsecurity FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='novelkioku_private' AND c.relkind='r'
  LOOP
    checked := checked + 1;
    IF NOT tbl.relrowsecurity THEN RAISE EXCEPTION 'RLS disabled: %',tbl.relname; END IF;
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','nk_publisher'] LOOP
      IF role_name <> 'nk_publisher' AND has_schema_privilege(role_name,'novelkioku_private','USAGE, CREATE') THEN
        RAISE EXCEPTION 'Unexpected schema usage: %',role_name;
      END IF;
      IF has_any_column_privilege(role_name,tbl.oid,'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'Unexpected column privilege: % %',role_name,tbl.relname;
      END IF;
      FOREACH privilege_name IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
        IF has_table_privilege(role_name,tbl.oid,privilege_name) THEN
          RAISE EXCEPTION 'Unexpected privilege: % % %',role_name,tbl.relname,privilege_name;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
  IF checked <> 11 THEN RAISE EXCEPTION 'Expected 11 tables, got %',checked; END IF;
END $$;
DO $access$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','nk_publisher'] LOOP
    EXECUTE format('SET LOCAL ROLE %I', role_name);
    PERFORM set_config('novelkioku.verified_owner','00000000-0000-4000-8000-000000000001',true);
    IF role_name <> 'nk_publisher' THEN
      PERFORM pg_temp.expect_error($q$SELECT novelkioku_private.publication('head',NULL)$q$, '42501');
    END IF;
    PERFORM pg_temp.expect_error('SELECT * FROM novelkioku_private.novels', '42501');
    PERFORM pg_temp.expect_error('INSERT INTO novelkioku_private.novels DEFAULT VALUES', '42501');
    PERFORM pg_temp.expect_error('UPDATE novelkioku_private.novels SET title=title', '42501');
    PERFORM pg_temp.expect_error('DELETE FROM novelkioku_private.novels', '42501');
    RESET ROLE;
    RAISE NOTICE 'Direct CRUD denied for %', role_name;
  END LOOP;
END $access$;

-- The existing fixture reuses an object for a different revision. V1 must fail closed.
SET LOCAL ROLE nk_publisher;
DO $$ BEGIN
  BEGIN
    PERFORM novelkioku_private.publication('head','00000000-0000-4000-8000-000000000030');
    RAISE EXCEPTION 'Unexpected compatible reference';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'UNSUPPORTED_REVISION_REFERENCE' THEN RAISE; END IF;
  END;
END $$;
RESET ROLE;

-- Isolate RLS from grants: even a probe with SELECT/INSERT grants sees no
-- rows and cannot insert without policies. These temporary grants roll back.
GRANT USAGE ON SCHEMA novelkioku_private TO novelkioku_rls_probe;
GRANT SELECT, INSERT ON novelkioku_private.novels TO novelkioku_rls_probe;
SET LOCAL ROLE novelkioku_rls_probe;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM novelkioku_private.novels) THEN
    RAISE EXCEPTION 'Default-deny RLS leaked rows';
  END IF;
  BEGIN
    INSERT INTO novelkioku_private.novels(owner_id,novel_id,title)
    VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000099','Mẫu');
    RAISE EXCEPTION 'Default-deny RLS allowed insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
ROLLBACK;
