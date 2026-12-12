-- Test-only rows, fault trigger and login all disappear before backup.
BEGIN;
SET LOCAL search_path=novelkioku_private,pg_catalog;
SET LOCAL novelkioku.verified_owner='00000000-0000-4000-8000-000000000065';
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000065');
INSERT INTO novels(owner_id,novel_id,title)
  SELECT current_setting('novelkioku.verified_owner')::uuid,gen_random_uuid(),'Thử' FROM generate_series(1,64);
INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
  SELECT owner_id,novel_id,gen_random_uuid(),i,'Tập' FROM novels CROSS JOIN generate_series(1,64) i
  WHERE owner_id=current_setting('novelkioku.verified_owner')::uuid;
INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
  SELECT owner_id,novel_id,volume_id,gen_random_uuid(),i,'Chương' FROM volumes CROSS JOIN generate_series(1,64) i
  WHERE owner_id=current_setting('novelkioku.verified_owner')::uuid AND position=1;
ANALYZE volumes,chapters;
CREATE ROLE nk_organizer LOGIN NOINHERIT;
GRANT nk_order_call TO nk_organizer WITH INHERIT FALSE, SET TRUE;
CREATE FUNCTION pg_temp.interrupt_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.position=2147483647 THEN RAISE EXCEPTION 'INTERRUPTED'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER order_fault BEFORE UPDATE ON chapters FOR EACH ROW EXECUTE FUNCTION pg_temp.interrupt_order();
SELECT novel_id AS novel,volume_id AS volume FROM volumes
  WHERE owner_id=current_setting('novelkioku.verified_owner')::uuid AND position=1 LIMIT 1 \gset
SELECT set_config('fixture.novel',:'novel',true) AS n,set_config('fixture.volume',:'volume',true) AS v \gset
SET LOCAL ROLE nk_order_owner;
DO $$
DECLARE
  plan json;
  stmt text;
  n uuid := current_setting('fixture.novel')::uuid;
  v uuid := current_setting('fixture.volume')::uuid;
  o uuid := current_setting('novelkioku.verified_owner')::uuid;
BEGIN
  FOREACH stmt IN ARRAY ARRAY[
    'SELECT volume_id,position,title FROM volumes WHERE owner_id=$1 AND novel_id=$2 ORDER BY position LIMIT 65 FOR UPDATE',
    'SELECT chapter_id,position FROM chapters WHERE owner_id=$1 AND novel_id=$2 AND volume_id=$3 ORDER BY position LIMIT 65 FOR UPDATE'
  ] LOOP
    EXECUTE 'EXPLAIN (ANALYZE,FORMAT JSON) '||stmt INTO plan USING o,n,v;
    IF plan::text NOT LIKE '%"Index Cond"%' OR plan::text LIKE '%Seq Scan%'
       OR (plan->0->'Plan'->>'Actual Rows')::numeric<>64 THEN RAISE EXCEPTION 'Order plan'; END IF;
    RAISE NOTICE 'CATALOG_ORDER_PLAN index=% rows=64 ms=%',substring(plan::text from '"Index Name": "([^"]+)"'),
      plan->0->>'Execution Time';
  END LOOP;
  PERFORM set_config('fixture.entries',(SELECT json_agg(json_build_object('id',chapter_id,
    'expected',position,'position',65-position) ORDER BY position)::text FROM chapters
    WHERE owner_id=o AND novel_id=n AND volume_id=v),true);
END $$;
RESET ROLE;
SET LOCAL SESSION AUTHORIZATION nk_organizer;
SET LOCAL ROLE nk_order_call;
DO $$
DECLARE
  n text := current_setting('fixture.novel');
  v text := current_setting('fixture.volume');
  entries text := current_setting('fixture.entries');
  stamp timestamptz;
  result text;
BEGIN
  IF nk_order.arrange('orderChapters',n,v,(entries::jsonb - 63)::text)<>'conflict' THEN RAISE EXCEPTION 'Partial list'; END IF;
  IF nk_order.arrange('orderChapters',n,v,jsonb_set(entries::jsonb,'{1,position}','64')::text)<>'invalid'
    OR nk_order.arrange('orderChapters',n,v,jsonb_set(entries::jsonb,'{1,id}',entries::jsonb->0->'id')::text)<>'invalid'
    OR nk_order.arrange('orderChapters',n,v,(entries::jsonb || '[{}]'::jsonb)::text)<>'invalid'
    THEN RAISE EXCEPTION 'Invalid permutation'; END IF;
  BEGIN
    PERFORM nk_order.arrange('orderChapters',n,v,jsonb_set(entries::jsonb,'{63,position}','2147483647')::text);
    RAISE EXCEPTION 'Expected fault';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INTERRUPTED' THEN RAISE; END IF; END;
  stamp:=clock_timestamp();
  result:=nk_order.arrange('orderChapters',n,v,entries);
  IF result<>'ordered' OR nk_order.arrange('orderChapters',n,v,entries)<>'conflict'
    THEN RAISE EXCEPTION 'Rollback or CAS failed'; END IF;
  RAISE NOTICE 'CATALOG_ORDER_MAX rows=64 bytes=% reply=% ms=%',octet_length(entries),octet_length(result),
    extract(epoch FROM clock_timestamp()-stamp)*1000;
END $$;
ROLLBACK;
SELECT 'CATALOG_ORDER_BOUNDS_ROLLBACK_OK';
