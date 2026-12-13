-- Disposable fixtures only. Roll back before any recovery snapshot.
BEGIN;
SET LOCAL search_path = novelkioku_private,pg_catalog;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000063');
INSERT INTO novels(owner_id,novel_id,title)
 SELECT '00000000-0000-4000-8000-000000000063',lpad(to_hex(i),32,'0')::uuid,'Đêm 🌙'
 FROM generate_series(0,4095) i;
INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
 SELECT owner_id,novel_id,lpad(to_hex(i),32,'0')::uuid,i,'Tập'
 FROM novels CROSS JOIN generate_series(1,4096) i
 WHERE owner_id='00000000-0000-4000-8000-000000000063' AND novel_id='00000000-0000-0000-0000-000000000000';
INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
 SELECT owner_id,novel_id,volume_id,lpad(to_hex(i),32,'0')::uuid,i,'Chương '||i||' · Một đêm trên biển 🌙'
 FROM volumes CROSS JOIN generate_series(1,4096) i
 WHERE owner_id='00000000-0000-4000-8000-000000000063' AND position=1;
ANALYZE novels,volumes,chapters;
SET LOCAL novelkioku.verified_owner='00000000-0000-4000-8000-000000000063';

SELECT 'SEARCH_ENV',current_setting('server_version'),collversion,
  EXISTS(SELECT FROM pg_available_extensions WHERE name='pg_trgm') AS trgm_available,
  EXISTS(SELECT FROM pg_available_extensions WHERE name='unaccent') AS unaccent_available,
  pg_indexes_size('novelkioku_private.novels')+pg_indexes_size('novelkioku_private.volumes')+
  pg_indexes_size('novelkioku_private.chapters') AS existing_index_bytes
FROM pg_collation WHERE collname='und-x-icu';
SET LOCAL ROLE nk_search_owner;
EXPLAIN (ANALYZE, BUFFERS) SELECT volume_id,title FROM novelkioku_private.volumes
 WHERE owner_id='00000000-0000-4000-8000-000000000063' AND novel_id='00000000-0000-0000-0000-000000000000'
 AND volume_id='00000000-0000-0000-0000-000000000001' LIMIT 4097;
SET LOCAL ROLE nk_search_call;
SET LOCAL statement_timeout='4s';
DO $$
DECLARE
  plan json; k text; p jsonb; label text; term text; n uuid:='00000000-0000-0000-0000-000000000000';
  v uuid:='00000000-0000-0000-0000-000000000001'; scope uuid;
BEGIN
  FOR label,term IN SELECT * FROM (VALUES ('exact','Chương 42 · Một đêm trên biển 🌙'),
    ('prefix-terminal','Chương 42'),('prefix','Chương 32'),('substring','tren bien'),('short','ư'),('common','đêm'),('continuation','đêm')) a LOOP
    scope:=CASE WHEN label IN ('short','common','continuation') THEN NULL ELSE n END;
    EXECUTE 'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT nk_search.find_titles(''chapter'',$1,$2,$3,20,$4)'
      INTO plan USING term,scope,CASE WHEN scope IS NULL THEN NULL ELSE v END,k;
    p:=nk_search.find_titles('chapter',term,scope,CASE WHEN scope IS NULL THEN NULL ELSE v END,20,k)::jsonb;
    IF jsonb_array_length(p->'rows') IS DISTINCT FROM (CASE WHEN label='exact' THEN 1 WHEN label='prefix-terminal' THEN 11 ELSE 20 END)
      OR (p->>'next' IS NULL)<>(label IN ('exact','prefix-terminal'))
      THEN RAISE EXCEPTION 'Search page size or continuation %',label; END IF;
    IF label='continuation' AND p#>>'{rows,0,chapterId}'<>'00000000-0000-0000-0000-000000000015'
      THEN RAISE EXCEPTION 'Traversal'; END IF;
    k:=CASE WHEN label='common' THEN p->>'next' END;
    RAISE NOTICE 'SEARCH_PLAN case=% ms=% hits=% reads=% temp=% bytes=%',label,plan->0->>'Execution Time',
      plan#>>'{0,Plan,Shared Hit Blocks}',plan#>>'{0,Plan,Shared Read Blocks}',plan#>>'{0,Plan,Temp Written Blocks}',octet_length(p::text);
  END LOOP;
END $$;
RESET ROLE;
INSERT INTO novels(owner_id,novel_id,title) VALUES ('00000000-0000-4000-8000-000000000063',gen_random_uuid(),'Đêm');
SET LOCAL ROLE nk_search_call;
DO $$ BEGIN
 IF nk_search.find_titles('novel','Đêm',NULL,NULL,20,NULL)::jsonb IS DISTINCT FROM '{"state":"unavailable"}'::jsonb
 THEN RAISE EXCEPTION 'Truncated result'; END IF;
END $$;
ROLLBACK;
SELECT 'SEARCH_SCALE_LIMIT_OK';
