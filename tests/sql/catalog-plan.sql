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
INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref)
 SELECT owner_id,novel_id,volume_id,gen_random_uuid(),i,
   CASE WHEN i<=51 THEN repeat(chr(1),512) ELSE 'Chương' END,
   CASE WHEN i<=51 THEN repeat(chr(1),2046)||lpad(i::text,2,'0') END
 FROM volumes CROSS JOIN generate_series(1,4096) i
 WHERE owner_id='00000000-0000-4000-8000-000000000063' AND novel_id='00000000-0000-0000-0000-000000000000'
   AND position=1;
ANALYZE novels,volumes,chapters;
SET LOCAL novelkioku.verified_owner='00000000-0000-4000-8000-000000000063';
SET LOCAL ROLE nk_catalog_owner;
DO $$
DECLARE
  plan json;
  stmt text;
BEGIN
  FOREACH stmt IN ARRAY ARRAY[
    $q$SELECT owner_id,novel_id,title,source_ref FROM novels WHERE owner_id='00000000-0000-4000-8000-000000000063'
       AND novel_id>'00000000-0000-0000-0000-000000000f00' ORDER BY novel_id LIMIT 51$q$,
    $q$SELECT owner_id,novel_id,volume_id,position,title FROM volumes WHERE owner_id='00000000-0000-4000-8000-000000000063'
       AND novel_id='00000000-0000-0000-0000-000000000000' AND position>3800 ORDER BY position LIMIT 51$q$,
    $q$SELECT owner_id,novel_id,volume_id,chapter_id,position,title,source_ref FROM chapters
       WHERE owner_id='00000000-0000-4000-8000-000000000063' AND novel_id='00000000-0000-0000-0000-000000000000'
       AND volume_id='00000000-0000-0000-0000-000000000001' AND position>3800 ORDER BY position LIMIT 51$q$
  ] LOOP
    EXECUTE 'EXPLAIN (ANALYZE,FORMAT JSON) '||stmt INTO plan;
    IF plan::text NOT LIKE '%"Index Cond"%' OR plan::text LIKE '%Seq Scan%'
       OR plan::text LIKE '%"Node Type": "Sort"%' OR (plan->0->'Plan'->>'Actual Rows')::numeric<>51
       THEN RAISE EXCEPTION 'Unbounded catalog plan'; END IF;
    RAISE NOTICE 'CATALOG_PLAN index=% rows=51 ms=%', substring(plan::text from '"Index Name": "([^"]+)"'),
      plan->0->>'Execution Time';
  END LOOP;
END $$;
SET LOCAL ROLE nk_catalog_call;
DO $$
DECLARE
  n uuid := '00000000-0000-0000-0000-000000000000';
  v uuid := '00000000-0000-0000-0000-000000000001';
  page text;
BEGIN
  page:=nk_catalog.read_page('listNovels',NULL,NULL,50,NULL,NULL);
  IF json_array_length(page::json)<>51 OR (page::json->0->>'novelId')::uuid<>n THEN RAISE EXCEPTION 'First UUID'; END IF;
  RAISE NOTICE 'CATALOG_UNICODE rows=51 bytes=%',octet_length(page);
  page:=nk_catalog.read_page('listVolumes',n,NULL,50,NULL,3800);
  IF json_array_length(page::json)<>51 OR page::json->0->>'position'<>'3801' THEN RAISE EXCEPTION 'Seek'; END IF;
  page:=nk_catalog.read_page('listChapters',n,v,32,NULL,NULL);
  IF json_array_length(page::json)<>33 OR octet_length(page) NOT BETWEEN 510000 AND 524288 THEN
    RAISE EXCEPTION 'Escaping'; END IF;
  RAISE NOTICE 'CATALOG_ESCAPED rows=33 bytes=% dataRow=%',octet_length(page),octet_length(page)+11;
  BEGIN
    PERFORM nk_catalog.read_page('listChapters',n,v,33,NULL,NULL);
    RAISE EXCEPTION 'Oversize lookahead';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'CATALOG_LIMIT' THEN RAISE; END IF; END;
  IF nk_catalog.read_page('listChapters',n,v,50,NULL,4096)<>'[]' THEN RAISE EXCEPTION 'End'; END IF;
END $$;
ROLLBACK;
SELECT 'CATALOG_PLAN_BOUNDS_OK';
