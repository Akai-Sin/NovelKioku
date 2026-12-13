BEGIN;
CREATE ROLE nk_progress_call NOLOGIN NOINHERIT;
CREATE ROLE nk_progress_owner NOLOGIN NOINHERIT;
GRANT nk_progress_owner TO CURRENT_USER;
CREATE SCHEMA nk_progress;
REVOKE ALL ON SCHEMA nk_progress FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_progress TO nk_progress_call,nk_progress_owner;
GRANT USAGE ON SCHEMA novelkioku_private,nk_cipher TO nk_progress_owner;
CREATE TABLE nk_progress.locations (
  owner_id uuid NOT NULL, chapter_id uuid NOT NULL, revision uuid NOT NULL,
  locator_version integer NOT NULL DEFAULT 1 CHECK(locator_version=1),
  byte_offset integer NOT NULL CHECK(byte_offset BETWEEN 0 AND 2097152),
  row_version integer NOT NULL CHECK(row_version>0),
  saved_at timestamptz(3) NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(saved_at)),
  PRIMARY KEY(owner_id,chapter_id),
  FOREIGN KEY(owner_id,chapter_id,revision) REFERENCES nk_cipher.commits(owner_id,chapter_id,revision)
);
ALTER TABLE nk_progress.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nk_progress.locations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON nk_progress.locations FROM PUBLIC,anon,authenticated,authenticator,service_role,nk_progress_call;
GRANT SELECT,INSERT(owner_id,chapter_id,revision,byte_offset,row_version),
  UPDATE(revision,byte_offset,row_version,saved_at) ON nk_progress.locations TO nk_progress_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id)
  ON novelkioku_private.chapters TO nk_progress_owner;
GRANT SELECT(owner_id,chapter_id,seq,revision) ON nk_cipher.commits TO nk_progress_owner;
GRANT SELECT(owner_id,chapter_id,revision,bytes) ON nk_cipher.requests TO nk_progress_owner;
CREATE POLICY progress_scope ON nk_progress.locations TO nk_progress_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY progress_scope ON novelkioku_private.chapters FOR SELECT TO nk_progress_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY progress_scope ON nk_cipher.commits FOR SELECT TO nk_progress_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY progress_scope ON nk_cipher.requests FOR SELECT TO nk_progress_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

-- Use the publisher's exact lock and fresh READ COMMITTED snapshots after waiting.
CREATE FUNCTION nk_progress.locate(novel uuid,volume uuid,chapter uuid,edition uuid,expected integer,mark integer)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $body$
DECLARE
  actor uuid:=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  head uuid;
  size_limit integer;
  saved nk_progress.locations%ROWTYPE;
  v integer;
BEGIN
  IF actor IS NULL OR current_setting('role')<>'nk_progress_call'
    OR current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'PROGRESS_DENIED'; END IF;
  IF edition IS NULL OR (mark IS NULL)<>(expected IS NULL) OR expected<0 OR mark<0 OR mark>2097152
    THEN RETURN 'invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || chapter::text,0));
  SELECT m.revision,r.bytes-82 INTO head,size_limit FROM novelkioku_private.chapters c
    JOIN nk_cipher.commits m USING(owner_id,chapter_id)
    JOIN nk_cipher.requests r ON r.owner_id=m.owner_id AND r.chapter_id=m.chapter_id AND r.revision=m.revision
    WHERE c.owner_id=actor AND c.novel_id=novel AND c.volume_id=volume AND c.chapter_id=chapter
      AND c.current_revision_id IS NULL ORDER BY m.seq DESC LIMIT 1;
  IF head IS NULL THEN RETURN 'unavailable'; END IF;
  IF head<>edition THEN RETURN 'outdated'; END IF;
  SELECT * INTO saved FROM nk_progress.locations WHERE owner_id=actor AND chapter_id=chapter;
  v:=coalesce(saved.row_version,0);
  IF mark IS NULL THEN
    IF v=0 THEN RETURN 'missing'; END IF;
    IF saved.revision<>head THEN RETURN 'older:'||v; END IF;
    RETURN 'current:'||v||':'||saved.byte_offset;
  END IF;
  IF mark>size_limit THEN RETURN 'invalid'; END IF;
  IF expected<>v THEN RETURN 'conflict'; END IF;
  IF saved.revision=head AND saved.byte_offset=mark THEN RETURN 'unchanged'; END IF;
  IF v=2147483647 THEN RETURN 'limit'; END IF;
  IF v=0 THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('progress:'||actor::text,0));
    IF (SELECT count(*) FROM (SELECT 1 FROM nk_progress.locations WHERE owner_id=actor LIMIT 64) bounded)>=64
      THEN RETURN 'limit'; END IF;
    INSERT INTO nk_progress.locations(owner_id,chapter_id,revision,byte_offset,row_version)
      VALUES(actor,chapter,head,mark,1);
  ELSE
    UPDATE nk_progress.locations SET revision=head,byte_offset=mark,row_version=v+1,saved_at=clock_timestamp()
      WHERE owner_id=actor AND chapter_id=chapter AND row_version=expected;
    IF NOT FOUND THEN RETURN 'conflict'; END IF;
  END IF;
  RETURN 'saved';
END
$body$;
REVOKE ALL ON FUNCTION nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer)
  FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer) TO nk_progress_call;
GRANT CREATE ON SCHEMA nk_progress TO nk_progress_owner;
ALTER FUNCTION nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer) OWNER TO nk_progress_owner;
REVOKE CREATE ON SCHEMA nk_progress FROM nk_progress_owner;
REVOKE nk_progress_owner FROM CURRENT_USER;
COMMIT;
