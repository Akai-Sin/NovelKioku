BEGIN;
CREATE ROLE nk_book_call NOLOGIN NOINHERIT;
CREATE ROLE nk_book_owner NOLOGIN NOINHERIT;
GRANT nk_book_owner TO CURRENT_USER;
CREATE SCHEMA nk_book;
REVOKE ALL ON SCHEMA nk_book FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_book TO nk_book_call,nk_book_owner;
GRANT USAGE ON SCHEMA novelkioku_private,nk_cipher TO nk_book_owner;
CREATE TABLE nk_book.locations (
  owner_id uuid NOT NULL, chapter_id uuid NOT NULL, revision uuid NOT NULL,
  locator_version integer NOT NULL DEFAULT 1 CHECK(locator_version=1),
  byte_offset integer NOT NULL CHECK(byte_offset BETWEEN 0 AND 2097152),
  bookmark_id uuid NOT NULL DEFAULT gen_random_uuid(),
  saved_at timestamptz(3) NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(saved_at)),
  PRIMARY KEY(owner_id,bookmark_id), UNIQUE(owner_id,chapter_id,revision,byte_offset),
  FOREIGN KEY(owner_id,chapter_id,revision) REFERENCES nk_cipher.commits(owner_id,chapter_id,revision)
);
ALTER TABLE nk_book.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nk_book.locations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON nk_book.locations FROM PUBLIC,anon,authenticated,authenticator,service_role,nk_book_call;
GRANT SELECT,DELETE,INSERT(owner_id,chapter_id,revision,byte_offset) ON nk_book.locations TO nk_book_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id)
  ON novelkioku_private.chapters TO nk_book_owner;
GRANT SELECT(owner_id,chapter_id,seq,revision) ON nk_cipher.commits TO nk_book_owner;
GRANT SELECT(owner_id,chapter_id,revision,bytes) ON nk_cipher.requests TO nk_book_owner;
CREATE POLICY book_scope ON nk_book.locations TO nk_book_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY book_scope ON novelkioku_private.chapters FOR SELECT TO nk_book_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY book_scope ON nk_cipher.commits FOR SELECT TO nk_book_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY book_scope ON nk_cipher.requests FOR SELECT TO nk_book_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

-- Use the publisher's exact lock and fresh READ COMMITTED snapshots after waiting.
CREATE FUNCTION nk_book.manage(novel uuid,volume uuid,chapter uuid,edition uuid,op text,entry uuid,mark integer)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $body$
DECLARE
  actor uuid:=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  head uuid;
  size_limit integer;
  saved nk_book.locations%ROWTYPE;
  batch text;
BEGIN
  IF actor IS NULL OR current_setting('role')<>'nk_book_call'
    OR current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'PROGRESS_DENIED'; END IF;
  IF edition IS NULL OR op IS NULL OR op NOT IN ('list','create','resume','remove')
    OR (op='create')<>(mark IS NOT NULL) OR (op IN ('resume','remove'))<>(entry IS NOT NULL)
    OR mark<0 OR mark>2097152 THEN RETURN 'invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || chapter::text,0));
  SELECT m.revision,r.bytes-82 INTO head,size_limit FROM novelkioku_private.chapters c
    JOIN nk_cipher.commits m USING(owner_id,chapter_id)
    JOIN nk_cipher.requests r ON r.owner_id=m.owner_id AND r.chapter_id=m.chapter_id AND r.revision=m.revision
    WHERE c.owner_id=actor AND c.novel_id=novel AND c.volume_id=volume AND c.chapter_id=chapter
      AND c.current_revision_id IS NULL ORDER BY m.seq DESC LIMIT 1;
  IF head IS NULL THEN RETURN 'unavailable'; END IF;
  IF head<>edition THEN RETURN 'outdated'; END IF;
  IF op='list' THEN
    SELECT string_agg(bookmark_id::text||':'||CASE WHEN revision=head THEN byte_offset::text ELSE 'old' END,
      ',' ORDER BY saved_at,bookmark_id) INTO batch FROM nk_book.locations WHERE owner_id=actor AND chapter_id=chapter;
    RETURN 'list:'||coalesce(batch,'');
  END IF;
  IF op='remove' THEN
    DELETE FROM nk_book.locations WHERE owner_id=actor AND chapter_id=chapter AND bookmark_id=entry;
    IF FOUND THEN RETURN 'removed'; END IF;
    RETURN 'missing';
  END IF;
  IF op='resume' THEN
    SELECT * INTO saved FROM nk_book.locations WHERE owner_id=actor AND chapter_id=chapter AND bookmark_id=entry;
    IF NOT FOUND THEN RETURN 'missing'; END IF;
    IF saved.revision<>head THEN RETURN 'older'; END IF;
    RETURN 'current:'||saved.byte_offset;
  END IF;
  IF mark>size_limit THEN RETURN 'invalid'; END IF;
  IF EXISTS(SELECT FROM nk_book.locations WHERE owner_id=actor AND chapter_id=chapter
    AND revision=head AND byte_offset=mark) THEN RETURN 'duplicate'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('book:'||actor::text,0));
  IF (SELECT count(*) FROM nk_book.locations WHERE owner_id=actor)>=64
    OR (SELECT count(*) FROM nk_book.locations WHERE owner_id=actor AND chapter_id=chapter)>=8
    THEN RETURN 'limit'; END IF;
  INSERT INTO nk_book.locations(owner_id,chapter_id,revision,byte_offset) VALUES(actor,chapter,head,mark);
  RETURN 'created';
END
$body$;
REVOKE ALL ON FUNCTION nk_book.manage(uuid,uuid,uuid,uuid,text,uuid,integer)
  FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_book.manage(uuid,uuid,uuid,uuid,text,uuid,integer) TO nk_book_call;
GRANT CREATE ON SCHEMA nk_book TO nk_book_owner;
ALTER FUNCTION nk_book.manage(uuid,uuid,uuid,uuid,text,uuid,integer) OWNER TO nk_book_owner;
REVOKE CREATE ON SCHEMA nk_book FROM nk_book_owner;
REVOKE nk_book_owner FROM CURRENT_USER;
COMMIT;
