BEGIN;
CREATE ROLE nk_read_call NOLOGIN NOINHERIT;
CREATE ROLE nk_read_owner NOLOGIN NOINHERIT;
GRANT nk_read_owner TO CURRENT_USER;
CREATE SCHEMA nk_read;
REVOKE ALL ON SCHEMA nk_read FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_read TO nk_read_call,nk_read_owner;
GRANT USAGE ON SCHEMA novelkioku_private,nk_cipher TO nk_read_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters TO nk_read_owner;
CREATE POLICY reader_scope ON novelkioku_private.chapters FOR SELECT TO nk_read_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,chapter_id,revision,object_id,request_id,parent,kek,mac,fingerprint,format,bytes,conflict) ON nk_cipher.requests TO nk_read_owner;
CREATE POLICY reader_scope ON nk_cipher.requests FOR SELECT TO nk_read_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,chapter_id,revision,seq,digest) ON nk_cipher.commits TO nk_read_owner;
CREATE POLICY reader_scope ON nk_cipher.commits FOR SELECT TO nk_read_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

-- The composite chapter FK proves volume ancestry. One statement snapshot,
-- even when another transaction publishes during object retrieval.
CREATE FUNCTION nk_read.chapter_head(novel uuid,volume uuid,chapter uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $body$
DECLARE
  subject uuid := nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  payload text;
BEGIN
  IF subject IS NULL OR current_setting('role') <> 'nk_read_call'
    OR current_setting('client_encoding') <> 'UTF8' THEN RAISE EXCEPTION 'READER_DENIED'; END IF;
  SELECT json_build_object('ownerId',c.owner_id,'novelId',c.novel_id,'volumeId',c.volume_id,
    'chapterId',c.chapter_id,'head',CASE WHEN h.revision IS NOT NULL THEN
      json_build_object('owner_id',r.owner_id,'chapter_id',r.chapter_id,'revision',h.revision,
        'digest',h.digest,'object_id',r.object_id,'request_id',r.request_id,'parent',r.parent,
        'kek',r.kek,'mac',r.mac,'fingerprint',r.fingerprint,'bytes',r.bytes,
        'format',r.format,'conflict',r.conflict) END)::text INTO payload
  FROM novelkioku_private.chapters c
  LEFT JOIN LATERAL (
    SELECT m.revision,m.digest FROM nk_cipher.commits m
    WHERE m.owner_id=c.owner_id AND m.chapter_id=c.chapter_id ORDER BY m.seq DESC LIMIT 1
  ) h ON true
  LEFT JOIN nk_cipher.requests r ON r.owner_id=c.owner_id AND r.chapter_id=c.chapter_id AND r.revision=h.revision
  WHERE c.owner_id=subject AND c.novel_id=novel AND c.volume_id=volume AND c.chapter_id=chapter
    AND c.current_revision_id IS NULL;
  IF octet_length(payload)>2048 THEN RAISE EXCEPTION 'READER_LIMIT'; END IF;
  RETURN coalesce(payload,'null');
END
$body$;
REVOKE ALL ON FUNCTION nk_read.chapter_head(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_read.chapter_head(uuid,uuid,uuid) TO nk_read_call;
GRANT CREATE ON SCHEMA nk_read TO nk_read_owner;
ALTER FUNCTION nk_read.chapter_head(uuid,uuid,uuid) OWNER TO nk_read_owner;
REVOKE CREATE ON SCHEMA nk_read FROM nk_read_owner;
REVOKE nk_read_owner FROM CURRENT_USER;
COMMIT;
