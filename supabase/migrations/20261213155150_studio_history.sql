BEGIN;
CREATE ROLE nk_history_call NOLOGIN NOINHERIT;
CREATE ROLE nk_history_owner NOLOGIN NOINHERIT;
GRANT nk_history_owner TO CURRENT_USER;
CREATE SCHEMA nk_history;
REVOKE ALL ON SCHEMA nk_history FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_history TO nk_history_call,nk_history_owner;
GRANT USAGE ON SCHEMA novelkioku_private,nk_cipher TO nk_history_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters TO nk_history_owner;
CREATE POLICY history_scope ON novelkioku_private.chapters FOR SELECT TO nk_history_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,chapter_id,revision,object_id,request_id,parent,kek,mac,fingerprint,format,bytes,conflict) ON nk_cipher.requests TO nk_history_owner;
CREATE POLICY history_scope ON nk_cipher.requests FOR SELECT TO nk_history_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,chapter_id,revision,seq,digest) ON nk_cipher.commits TO nk_history_owner;
CREATE POLICY history_scope ON nk_cipher.commits FOR SELECT TO nk_history_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

-- The composite chapter FK proves volume ancestry. One statement snapshot,
-- even when another transaction publishes during object retrieval.
CREATE FUNCTION nk_history.inspect_revision(novel uuid,volume uuid,chapter uuid,
  page_size integer,boundary bigint,edition uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $body$
DECLARE
  subject uuid := nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  payload text;
  items jsonb := '[]';
  item record;
  expected_id uuid;
  prior_seq bigint := boundary;
  continuation bigint;
  n integer := 0;
BEGIN
  IF subject IS NULL OR current_setting('role') <> 'nk_history_call'
    OR current_setting('client_encoding') <> 'UTF8' THEN RAISE EXCEPTION 'STUDIO_DENIED'; END IF;
  IF NOT EXISTS (SELECT FROM novelkioku_private.chapters c
    WHERE c.owner_id=subject AND c.novel_id=novel AND c.volume_id=volume AND c.chapter_id=chapter
      AND c.current_revision_id IS NULL) THEN RETURN 'null'; END IF;

  IF edition IS NOT NULL THEN
    IF page_size IS NOT NULL OR boundary IS NOT NULL THEN RAISE EXCEPTION 'STUDIO_MODE'; END IF;
    SELECT json_build_array(h.seq,json_build_object('ownerId',subject,'novelId',novel,'volumeId',volume,
      'chapterId',chapter,'head',json_build_object('owner_id',r.owner_id,'chapter_id',r.chapter_id,
        'revision',h.revision,'digest',h.digest,'object_id',r.object_id,'request_id',r.request_id,
        'parent',r.parent,'kek',r.kek,'mac',r.mac,'fingerprint',r.fingerprint,'bytes',r.bytes,
        'format',r.format,'conflict',r.conflict)))::text INTO payload
    FROM nk_cipher.commits h JOIN nk_cipher.requests r USING(owner_id,chapter_id,revision)
    WHERE h.owner_id=subject AND h.chapter_id=chapter AND h.revision=edition AND NOT r.conflict
      AND h.seq BETWEEN 1 AND 9007199254740991;
    IF octet_length(payload)>2048 THEN RAISE EXCEPTION 'STUDIO_LIMIT'; END IF;
    RETURN coalesce(payload,'null');
  END IF;

  IF page_size IS NULL OR page_size NOT BETWEEN 1 AND 20 OR boundary NOT BETWEEN 1 AND 9007199254740991
    THEN RAISE EXCEPTION 'STUDIO_BOUND'; END IF;
  -- Re-anchor the exclusive bound to its committed parent in this snapshot.
  IF boundary IS NOT NULL THEN
    SELECT r.parent INTO expected_id FROM nk_cipher.commits m
      JOIN nk_cipher.requests r USING(owner_id,chapter_id,revision)
      WHERE m.owner_id=subject AND m.chapter_id=chapter AND m.seq=boundary AND NOT r.conflict;
    IF NOT FOUND THEN RETURN 'null'; END IF;
    IF (boundary=1) <> (expected_id IS NULL) THEN RAISE EXCEPTION 'STUDIO_CHAIN'; END IF;
  END IF;
  FOR item IN
    SELECT m.seq,m.revision,r.parent,r.bytes,r.conflict FROM nk_cipher.commits m
      JOIN nk_cipher.requests r USING(owner_id,chapter_id,revision)
      WHERE m.owner_id=subject AND m.chapter_id=chapter AND (boundary IS NULL OR m.seq<boundary)
      ORDER BY m.seq DESC LIMIT page_size+1
  LOOP
    IF item.seq NOT BETWEEN 1 AND 9007199254740991 OR item.conflict OR item.bytes NOT BETWEEN 82 AND 2097234
      OR (item.seq=1) <> (item.parent IS NULL) OR item.parent=item.revision
      OR (prior_seq IS NOT NULL AND (item.seq<>prior_seq-1 OR expected_id IS DISTINCT FROM item.revision))
      THEN RAISE EXCEPTION 'STUDIO_CHAIN'; END IF;
    IF n=page_size THEN continuation:=prior_seq; EXIT; END IF;
    items:=items || jsonb_build_array(jsonb_build_object('revisionId',item.revision,'parent',item.parent,
      'sequence',item.seq,'byteLength',item.bytes-82));
    prior_seq:=item.seq;
    expected_id:=item.parent;
    n:=n+1;
  END LOOP;
  IF continuation IS NULL AND prior_seq>1 THEN RAISE EXCEPTION 'STUDIO_CHAIN'; END IF;
  payload:=jsonb_build_object('ownerId',subject,'novelId',novel,'volumeId',volume,'chapterId',chapter,
    'state','available','rows',items,'nextBefore',continuation)::text;
  IF octet_length(payload)>4096 THEN RAISE EXCEPTION 'STUDIO_LIMIT'; END IF;
  RETURN payload;
END
$body$;
REVOKE ALL ON FUNCTION nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid) FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid) TO nk_history_call;
GRANT CREATE ON SCHEMA nk_history TO nk_history_owner;
ALTER FUNCTION nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid) OWNER TO nk_history_owner;
REVOKE CREATE ON SCHEMA nk_history FROM nk_history_owner;
REVOKE nk_history_owner FROM CURRENT_USER;
COMMIT;
