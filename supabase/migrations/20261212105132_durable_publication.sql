-- Server-only capability. No login, authenticator or client gets membership.
BEGIN;
CREATE ROLE nk_publisher NOLOGIN NOINHERIT;
CREATE ROLE nk_publication_executor NOLOGIN NOINHERIT;
GRANT nk_publication_executor TO CURRENT_USER;
GRANT USAGE ON SCHEMA novelkioku_private TO nk_publisher, nk_publication_executor;
GRANT SELECT (owner_id, chapter_id, current_revision_id), UPDATE (current_revision_id)
  ON novelkioku_private.chapters TO nk_publication_executor;
GRANT SELECT, INSERT ON novelkioku_private.chapter_objects,
  novelkioku_private.chapter_revisions, novelkioku_private.publish_requests TO nk_publication_executor;
GRANT UPDATE (state, committed_revision_id)
  ON novelkioku_private.publish_requests TO nk_publication_executor;

-- Only the trusted server may establish the transaction-local identity.
-- A custom setting alone never grants this capability.
CREATE POLICY publication_owner ON novelkioku_private.chapters TO nk_publication_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner', true), '')::uuid);
CREATE POLICY publication_owner ON novelkioku_private.chapter_objects TO nk_publication_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner', true), '')::uuid);
CREATE POLICY publication_owner ON novelkioku_private.chapter_revisions TO nk_publication_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner', true), '')::uuid);
CREATE POLICY publication_owner ON novelkioku_private.publish_requests TO nk_publication_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner', true), '')::uuid);

CREATE FUNCTION novelkioku_private.publication(
  operation text, chapter uuid, request_key text DEFAULT NULL,
  base uuid DEFAULT NULL, digest text DEFAULT NULL, bytes integer DEFAULT NULL,
  media_type text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $publication$
DECLARE
  actor uuid := nullif(current_setting('novelkioku.verified_owner', true), '')::uuid;
  head uuid;
  loaded record;
  ordinal integer;
  reserved uuid;
  req novelkioku_private.publish_requests%ROWTYPE;
  obj novelkioku_private.chapter_objects%ROWTYPE;
  ref jsonb;
BEGIN
  IF actor IS NULL THEN RAISE insufficient_privilege USING MESSAGE = 'IDENTITY_REQUIRED'; END IF;
  IF operation IS NULL OR operation NOT IN ('head','reserve','finish') THEN
    RAISE EXCEPTION 'INVALID_OPERATION';
  END IF;

  -- Readers see one snapshot. Writers serialize on the chapter first, then the request.
  IF operation = 'head' THEN
    SELECT c.current_revision_id, o AS metadata INTO loaded
    FROM novelkioku_private.chapters c
    LEFT JOIN novelkioku_private.chapter_revisions r
      ON (r.owner_id,r.chapter_id,r.revision_id) = (c.owner_id,c.chapter_id,c.current_revision_id)
    LEFT JOIN novelkioku_private.chapter_objects o
      ON (o.owner_id,o.chapter_id,o.object_id) = (r.owner_id,r.chapter_id,r.object_id)
    WHERE c.owner_id = actor AND c.chapter_id = chapter;
    IF NOT FOUND THEN RETURN NULL; END IF;
    head := loaded.current_revision_id;
    obj := loaded.metadata;
    IF head IS NULL THEN
      RETURN jsonb_build_object('ownerId',actor,'chapterId',chapter,'current',NULL);
    END IF;
    reserved := head;
  ELSE
    IF request_key IS NULL OR request_key !~ '^[A-Za-z0-9_-]{1,128}$' THEN
      RAISE EXCEPTION 'INVALID_REQUEST_ID';
    END IF;
    SELECT current_revision_id INTO head FROM novelkioku_private.chapters
      WHERE owner_id = actor AND chapter_id = chapter FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CHAPTER_NOT_FOUND'; END IF;
    SELECT * INTO req FROM novelkioku_private.publish_requests
      WHERE owner_id = actor AND chapter_id = chapter AND request_id = request_key FOR UPDATE;
    IF FOUND THEN
      SELECT * INTO STRICT obj FROM novelkioku_private.chapter_objects
        WHERE owner_id = actor AND chapter_id = chapter AND object_id = req.object_id;
      IF operation = 'reserve' AND
        (req.expected_revision_id,obj.sha256,obj.byte_length,obj.format)
        IS DISTINCT FROM (base,digest,bytes,media_type) THEN
        RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH';
      END IF;
    ELSE
      IF operation = 'finish' THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
      IF head IS DISTINCT FROM base THEN RAISE EXCEPTION 'REVISION_CONFLICT'; END IF;
      -- The v1 port uses one fresh v4 UUID for both identities.
      reserved := gen_random_uuid();
      INSERT INTO novelkioku_private.chapter_objects
        (owner_id,chapter_id,object_id,object_key,byte_length,sha256,format)
        VALUES (actor,chapter,reserved,'revisions/' || reserved,bytes,digest,media_type)
        RETURNING * INTO obj;
      INSERT INTO novelkioku_private.publish_requests
        (owner_id,chapter_id,request_id,expected_revision_id,reserved_revision_id,object_id,state)
        VALUES (actor,chapter,request_key,base,reserved,reserved,'pending')
        RETURNING * INTO req;
    END IF;
    reserved := req.reserved_revision_id;
    IF operation = 'finish' AND req.state = 'pending' THEN
      IF head IS DISTINCT FROM req.expected_revision_id THEN
        req.state := 'conflict';
      ELSE
        ordinal := 0;
        IF head IS NOT NULL THEN
          SELECT sequence_number INTO STRICT ordinal FROM novelkioku_private.chapter_revisions
            WHERE owner_id = actor AND chapter_id = chapter AND revision_id = head;
        END IF;
        IF ordinal = 2147483647 THEN RAISE EXCEPTION 'REVISION_SEQUENCE_EXHAUSTED'; END IF;
        INSERT INTO novelkioku_private.chapter_revisions
          (owner_id,chapter_id,revision_id,object_id,parent_revision_id,sequence_number)
          VALUES (actor,chapter,reserved,obj.object_id,head,ordinal+1);
        UPDATE novelkioku_private.chapters SET current_revision_id = reserved
          WHERE owner_id = actor AND chapter_id = chapter;
        req.state := 'committed';
        req.committed_revision_id := reserved;
      END IF;
      UPDATE novelkioku_private.publish_requests
        SET state = req.state, committed_revision_id = req.committed_revision_id
        WHERE owner_id = actor AND chapter_id = chapter AND request_id = request_key;
    END IF;
  END IF;

  -- Restore-as-new references require a later contract. Never invent a different object key.
  IF reserved IS DISTINCT FROM obj.object_id OR
     reserved::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab]' THEN
    RAISE EXCEPTION 'UNSUPPORTED_REVISION_REFERENCE';
  END IF;
  ref := jsonb_build_object('id',reserved,'objectKey',obj.object_key,
    'byteLength',obj.byte_length,'sha256',obj.sha256,'format',obj.format);
  IF operation = 'head' THEN
    RETURN jsonb_build_object('ownerId',actor,'chapterId',chapter,'current',ref);
  END IF;
  RETURN jsonb_build_object('requestId',request_key,'expected',req.expected_revision_id,
    'state',req.state,'revision',ref);
END
$publication$;

REVOKE ALL ON FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)
  TO nk_publisher;
GRANT CREATE ON SCHEMA novelkioku_private TO nk_publication_executor;
ALTER FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text)
  OWNER TO nk_publication_executor;
REVOKE CREATE ON SCHEMA novelkioku_private FROM nk_publication_executor;
REVOKE nk_publication_executor FROM CURRENT_USER;
COMMIT;
