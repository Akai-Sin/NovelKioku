BEGIN;
CREATE ROLE nk_draft_call NOLOGIN NOINHERIT;
CREATE ROLE nk_draft_owner NOLOGIN NOINHERIT;
GRANT nk_draft_owner TO CURRENT_USER;
CREATE SCHEMA nk_draft;
REVOKE ALL ON SCHEMA nk_draft FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_draft TO nk_draft_call,nk_draft_owner;
GRANT USAGE ON SCHEMA novelkioku_private,nk_cipher TO nk_draft_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,current_revision_id) ON novelkioku_private.chapters TO nk_draft_owner;
CREATE POLICY draft_scope ON novelkioku_private.chapters FOR SELECT TO nk_draft_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,bytes) ON nk_cipher.requests TO nk_draft_owner;
CREATE POLICY draft_scope ON nk_cipher.requests FOR SELECT TO nk_draft_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
GRANT SELECT(owner_id,chapter_id,revision,seq) ON nk_cipher.commits TO nk_draft_owner;
CREATE POLICY draft_scope ON nk_cipher.commits FOR SELECT TO nk_draft_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);


CREATE TABLE nk_draft.attempts (
  owner_id uuid NOT NULL, chapter_id uuid NOT NULL, draft_id uuid NOT NULL, request_id uuid NOT NULL,
  base uuid, expected integer NOT NULL CHECK(expected>=0),
  object_id uuid UNIQUE, bytes integer NOT NULL CHECK(bytes BETWEEN 82 AND 2097234),
  kek bigint NOT NULL CHECK(kek BETWEEN 1 AND 4294967295),
  mac bigint NOT NULL CHECK(mac BETWEEN 1 AND 4294967295),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
  digest text CHECK(digest ~ '^[0-9a-f]{64}$'),
  state text NOT NULL CHECK(state IN ('saved','pending','conflict','unchanged')),
  reserved_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(owner_id,chapter_id,draft_id,request_id),
  FOREIGN KEY(owner_id,chapter_id) REFERENCES novelkioku_private.chapters(owner_id,chapter_id),
  FOREIGN KEY(owner_id,chapter_id,base) REFERENCES nk_cipher.commits(owner_id,chapter_id,revision),
  CHECK((state='unchanged')=(object_id IS NULL)),
  CHECK((state IN ('saved','conflict'))=(digest IS NOT NULL)),
  CHECK(CASE WHEN state='unchanged' THEN expected>0 ELSE expected<2147483647 END)
);
CREATE UNIQUE INDEX draft_step ON nk_draft.attempts(owner_id,chapter_id,draft_id,expected) WHERE state='saved';
ALTER TABLE nk_draft.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nk_draft.attempts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON nk_draft.attempts FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT SELECT,INSERT,UPDATE(state,digest) ON nk_draft.attempts TO nk_draft_owner;
CREATE POLICY draft_scope ON nk_draft.attempts TO nk_draft_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

-- Lock order: chapter publication lock first, owner capacity lock second.
CREATE FUNCTION nk_draft.fits(subject uuid, extra integer) RETURNS boolean
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $body$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(subject::text,1));
  RETURN (SELECT count(*)<64 AND coalesce(sum(bytes),0)+extra<=8388608 FROM (
    SELECT bytes FROM nk_cipher.requests WHERE owner_id=subject
    UNION ALL SELECT bytes FROM nk_draft.attempts WHERE owner_id=subject AND object_id IS NOT NULL
  ) a);
END
$body$;
CREATE FUNCTION nk_draft.guard_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $body$
BEGIN
  -- Fenced operator restores use the authenticated aggregate preflight.
  IF current_setting('role')='nk_publisher' AND
    (NEW.owner_id IS DISTINCT FROM nullif(current_setting('novelkioku.verified_owner',true),'')::uuid
     OR NOT nk_draft.fits(NEW.owner_id,NEW.bytes)) THEN RAISE EXCEPTION 'CAPACITY'; END IF;
  RETURN NEW;
END
$body$;
CREATE TRIGGER reserve_capacity BEFORE INSERT ON nk_cipher.requests
  FOR EACH ROW EXECUTE FUNCTION nk_draft.guard_capacity();

CREATE FUNCTION nk_draft.manage(op text, novel uuid, volume uuid, chapter uuid, draft uuid,
  ticket uuid, anchor uuid, prior integer, size_bytes integer, wrapping bigint, signing bigint,
  proof text, checksum text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET timezone='UTC' AS $body$
DECLARE
  subject uuid := nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  r nk_draft.attempts%ROWTYPE;
  latest nk_draft.attempts%ROWTYPE;
  head uuid;
  current_version integer;
BEGIN
  IF subject IS NULL OR current_setting('role')<>'nk_draft_call' OR draft IS NULL
    OR op IS NULL OR op NOT IN ('read','probe','reserve','same','finish')
    OR (op<>'read' AND ticket IS NULL) OR current_setting('client_encoding')<>'UTF8'
    THEN RAISE EXCEPTION 'DRAFT_DENIED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(subject::text||chapter::text,0));
  IF NOT EXISTS (SELECT FROM novelkioku_private.chapters c WHERE c.owner_id=subject AND c.chapter_id=chapter
    AND c.novel_id=novel AND c.volume_id=volume AND c.current_revision_id IS NULL) THEN RETURN 'unavailable'; END IF;
  SELECT revision INTO head FROM nk_cipher.commits WHERE owner_id=subject AND chapter_id=chapter ORDER BY seq DESC LIMIT 1;
  SELECT * INTO latest FROM nk_draft.attempts WHERE owner_id=subject AND chapter_id=chapter AND draft_id=draft
    AND state='saved' ORDER BY expected DESC LIMIT 1;
  current_version:=coalesce(latest.expected+1,0);
  SELECT * INTO r FROM nk_draft.attempts WHERE owner_id=subject AND chapter_id=chapter AND draft_id=draft AND request_id=ticket;
  IF op='read' THEN
    IF ticket IS NULL THEN r:=latest; END IF;
    IF r.state IS NULL THEN RETURN 'absent'; END IF;
  ELSIF r.state IS NOT NULL THEN
    IF op='finish' THEN
      IF r.base IS DISTINCT FROM anchor OR r.expected IS DISTINCT FROM prior OR r.bytes IS DISTINCT FROM size_bytes
        OR r.mac IS DISTINCT FROM signing OR r.kek IS DISTINCT FROM wrapping OR r.fingerprint IS DISTINCT FROM proof
        OR checksum IS NULL OR (r.digest IS NOT NULL AND r.digest<>checksum) THEN RAISE EXCEPTION 'DRAFT_MISMATCH'; END IF;
      IF r.state='pending' THEN
        UPDATE nk_draft.attempts SET digest=checksum,state=CASE
          WHEN head IS NOT DISTINCT FROM anchor AND current_version=prior THEN 'saved' ELSE 'conflict' END
          WHERE object_id=r.object_id RETURNING * INTO STRICT r;
      END IF;
    END IF;
  ELSE
    IF op='finish' THEN RAISE EXCEPTION 'DRAFT_MISSING'; END IF;
    IF anchor IS DISTINCT FROM head OR (current_version>0 AND latest.base IS DISTINCT FROM anchor)
      THEN RETURN 'outdated'; END IF;
    IF prior IS DISTINCT FROM current_version THEN RETURN 'conflict'; END IF;
    IF op='probe' THEN
      IF current_version=0 THEN RETURN 'absent'; END IF;
      RETURN to_jsonb(latest)::text;
    END IF;
    IF op='reserve' AND prior=2147483647 THEN RETURN 'limit'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(subject::text,1));
    IF (SELECT count(*) FROM nk_draft.attempts WHERE owner_id=subject)>=64
      OR (op='reserve' AND NOT nk_draft.fits(subject,size_bytes)) THEN RETURN 'limit'; END IF;
    INSERT INTO nk_draft.attempts(owner_id,chapter_id,draft_id,request_id,base,expected,object_id,bytes,kek,mac,fingerprint,state)
      VALUES(subject,chapter,draft,ticket,anchor,prior,CASE WHEN op='reserve' THEN gen_random_uuid() END,
        size_bytes,wrapping,signing,proof,CASE WHEN op='same' THEN 'unchanged' ELSE 'pending' END)
      RETURNING * INTO r;
  END IF;
  RETURN to_jsonb(r)::text;
END
$body$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA nk_draft FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_draft.manage(text,uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,bigint,bigint,text,text) TO nk_draft_call;
GRANT CREATE ON SCHEMA nk_draft TO nk_draft_owner;
ALTER FUNCTION nk_draft.manage(text,uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,bigint,bigint,text,text) OWNER TO nk_draft_owner;
ALTER FUNCTION nk_draft.guard_capacity() OWNER TO nk_draft_owner;
ALTER FUNCTION nk_draft.fits(uuid,integer) OWNER TO nk_draft_owner;
REVOKE CREATE ON SCHEMA nk_draft FROM nk_draft_owner;
REVOKE nk_draft_owner FROM CURRENT_USER;
COMMIT;
