BEGIN;
CREATE ROLE nk_order_call NOLOGIN NOINHERIT;
CREATE ROLE nk_order_owner NOLOGIN NOINHERIT;
GRANT nk_order_owner TO CURRENT_USER;
CREATE SCHEMA nk_order;
REVOKE ALL ON SCHEMA nk_order FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_order TO nk_order_call,nk_order_owner;
GRANT USAGE ON SCHEMA novelkioku_private TO nk_order_owner;
GRANT SELECT(owner_id,novel_id)
  ON novelkioku_private.novels TO nk_order_owner;
CREATE POLICY order_read ON novelkioku_private.novels FOR SELECT TO nk_order_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,novel_id,volume_id,position,title), INSERT(owner_id,novel_id,volume_id,position,title), UPDATE(position)
  ON novelkioku_private.volumes TO nk_order_owner;
CREATE POLICY order_read ON novelkioku_private.volumes FOR SELECT TO nk_order_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY order_slot ON novelkioku_private.volumes FOR UPDATE TO nk_order_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,position), UPDATE(position)
  ON novelkioku_private.chapters TO nk_order_owner;
CREATE POLICY order_read ON novelkioku_private.chapters FOR SELECT TO nk_order_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY order_slot ON novelkioku_private.chapters FOR UPDATE TO nk_order_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY order_default ON novelkioku_private.volumes FOR INSERT TO nk_order_owner
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid
    AND position=1 AND title='Tập mặc định');

-- Coordinate the previously deployed INSERT ... ON CONFLICT writer too.
-- An invoker trigger has no additional rights. Locks expire at transaction end.
CREATE FUNCTION nk_order.lock_parent() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, pg_temp AS $lock$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text||'/'||NEW.novel_id::text,605));
  RETURN NEW;
END
$lock$;
REVOKE ALL ON FUNCTION nk_order.lock_parent() FROM PUBLIC,anon,authenticated,authenticator,service_role;
CREATE TRIGGER order_insert BEFORE INSERT ON novelkioku_private.volumes
  FOR EACH ROW EXECUTE FUNCTION nk_order.lock_parent();
CREATE TRIGGER order_insert BEFORE INSERT ON novelkioku_private.chapters
  FOR EACH ROW EXECUTE FUNCTION nk_order.lock_parent();

CREATE FUNCTION nk_order.arrange(op text, novel text, volume text, entries text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $body$
DECLARE
  subject text := current_setting('novelkioku.verified_owner',true);
  pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  initial boolean := op='ensureDefaultVolume';
  books boolean := op='orderVolumes';
  data json;
  elem json;
  ids uuid[] := '{}';
  prior integer[] := '{}';
  desired integer[] := '{}';
  scratch integer[];
  row_data record;
  idx integer := 0;
  pass integer;
  target_slot integer;
  exact_default boolean := false;
BEGIN
  IF session_user<>'nk_organizer' OR current_setting('role')<>'nk_order_call'
    OR subject IS NULL OR subject !~ pattern OR current_setting('transaction_isolation')<>'read committed'
    OR current_setting('client_encoding')<>'UTF8' THEN RAISE EXCEPTION 'ORDER_DENIED'; END IF;
  IF op IS NULL OR op NOT IN ('ensureDefaultVolume','orderVolumes','orderChapters')
    OR novel IS NULL OR novel !~ pattern OR (volume IS NULL)<>books OR volume !~ pattern
    OR entries IS NULL OR octet_length(entries)>8192 THEN RETURN 'invalid'; END IF;
  data:=entries::json;
  IF json_typeof(data)<>'array' THEN RETURN 'invalid'; END IF;
  IF (initial AND json_array_length(data)<>0)
    OR (NOT initial AND json_array_length(data) NOT BETWEEN 1 AND 64) THEN RETURN 'invalid'; END IF;
  FOR elem IN SELECT value FROM json_array_elements(data) LOOP
    IF json_typeof(elem)<>'object' THEN RETURN 'invalid'; END IF;
    IF (SELECT count(*) FROM json_object_keys(elem))<>3
      OR json_typeof(elem->'id') IS DISTINCT FROM 'string' OR (elem->>'id') !~ pattern
      OR json_typeof(elem->'expected') IS DISTINCT FROM 'number' OR (elem->>'expected') !~ '^[1-9][0-9]{0,9}$'
      OR json_typeof(elem->'position') IS DISTINCT FROM 'number' OR (elem->>'position') !~ '^[1-9][0-9]{0,9}$'
      THEN RETURN 'invalid'; END IF;
    IF (elem->>'id')::uuid=ANY(ids) OR (elem->>'expected')::integer<=coalesce(prior[cardinality(prior)],0)
      OR (elem->>'position')::integer=ANY(desired) THEN RETURN 'invalid'; END IF;
    ids:=array_append(ids,(elem->>'id')::uuid);
    prior:=array_append(prior,(elem->>'expected')::integer);
    desired:=array_append(desired,(elem->>'position')::integer);
  END LOOP;

  PERFORM pg_advisory_xact_lock(hashtextextended(subject||'/'||novel,605));
  IF NOT EXISTS (SELECT 1 FROM novelkioku_private.novels WHERE owner_id=subject::uuid AND novel_id=novel::uuid)
    THEN RETURN 'missing'; END IF;
  IF initial OR books THEN
    FOR row_data IN SELECT volume_id,position,title FROM novelkioku_private.volumes
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid ORDER BY position LIMIT 65 FOR UPDATE LOOP
      idx:=idx+1;
      IF initial THEN
        exact_default:=row_data.volume_id=volume::uuid AND row_data.position=1 AND row_data.title='Tập mặc định';
        IF idx>1 OR NOT exact_default THEN RETURN 'conflict'; END IF;
      ELSIF row_data.volume_id IS DISTINCT FROM ids[idx] OR row_data.position IS DISTINCT FROM prior[idx]
        THEN RETURN 'conflict'; END IF;
    END LOOP;
    IF initial THEN
      IF exact_default THEN RETURN 'replayed'; END IF;
      INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
        VALUES(subject::uuid,novel::uuid,volume::uuid,1,'Tập mặc định');
      RETURN 'created';
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM novelkioku_private.volumes WHERE owner_id=subject::uuid
      AND novel_id=novel::uuid AND volume_id=volume::uuid) THEN RETURN 'missing'; END IF;
    FOR row_data IN SELECT chapter_id,position FROM novelkioku_private.chapters
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid
      ORDER BY position LIMIT 65 FOR UPDATE LOOP
      idx:=idx+1;
      IF row_data.chapter_id IS DISTINCT FROM ids[idx] OR row_data.position IS DISTINCT FROM prior[idx]
        THEN RETURN 'conflict'; END IF;
    END LOOP;
  END IF;
  IF idx<>cardinality(ids) THEN RETURN 'conflict'; END IF;
  IF prior=desired THEN RETURN 'unchanged'; END IF;

  -- At most 128 excluded slots. The first 192 contain at least 64 free slots.
  scratch:=ARRAY(SELECT n FROM generate_series(1,192) n WHERE n<>ALL(prior) AND n<>ALL(desired)
                 ORDER BY n LIMIT idx);
  IF cardinality(scratch)<>idx THEN RAISE EXCEPTION 'ORDER_FAILED'; END IF;
  FOR pass IN 1..2 LOOP
    FOR i IN 1..idx LOOP
      IF prior[i]=desired[i] THEN CONTINUE; END IF;
      target_slot:=CASE WHEN pass=1 THEN scratch[i] ELSE desired[i] END;
      IF books THEN
        UPDATE novelkioku_private.volumes SET position=target_slot WHERE owner_id=subject::uuid
          AND novel_id=novel::uuid AND volume_id=ids[i];
      ELSE
        UPDATE novelkioku_private.chapters SET position=target_slot WHERE owner_id=subject::uuid
          AND novel_id=novel::uuid AND volume_id=volume::uuid AND chapter_id=ids[i];
      END IF;
      IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_FAILED'; END IF;
    END LOOP;
  END LOOP;
  RETURN 'ordered';
EXCEPTION
  WHEN unique_violation THEN RETURN 'conflict';
  WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN 'invalid';
END
$body$;
REVOKE ALL ON FUNCTION nk_order.arrange(text,text,text,text) FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_order.arrange(text,text,text,text) TO nk_order_call;
GRANT CREATE ON SCHEMA nk_order TO nk_order_owner;
ALTER FUNCTION nk_order.arrange(text,text,text,text) OWNER TO nk_order_owner;
REVOKE CREATE ON SCHEMA nk_order FROM nk_order_owner;
REVOKE nk_order_owner FROM CURRENT_USER;
COMMIT;
