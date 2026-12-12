BEGIN;
-- Disable the historical publication capability before enabling the new one.
GRANT nk_publication_executor TO CURRENT_USER;
REVOKE EXECUTE ON FUNCTION novelkioku_private.publication(text,uuid,text,uuid,text,integer,text) FROM nk_publisher;
REVOKE nk_publication_executor FROM CURRENT_USER;

CREATE ROLE nk_cipher_executor NOLOGIN NOINHERIT;
GRANT nk_cipher_executor TO CURRENT_USER;
CREATE SCHEMA nk_cipher;
REVOKE ALL ON SCHEMA nk_cipher FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA nk_cipher TO nk_cipher_executor, nk_publisher;
GRANT USAGE ON SCHEMA novelkioku_private TO nk_cipher_executor;
GRANT SELECT(owner_id,chapter_id,current_revision_id) ON novelkioku_private.chapters TO nk_cipher_executor;
CREATE POLICY cipher_scope ON novelkioku_private.chapters FOR SELECT TO nk_cipher_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

CREATE TABLE nk_cipher.requests (
  owner_id uuid NOT NULL, chapter_id uuid NOT NULL,
  request_id text NOT NULL CHECK (request_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  revision uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  object_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  parent uuid, kek bigint NOT NULL CHECK (kek BETWEEN 1 AND 4294967295),
  mac bigint NOT NULL CHECK (mac BETWEEN 1 AND 4294967295),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  bytes integer NOT NULL CHECK (bytes BETWEEN 82 AND 2097234),
  format smallint NOT NULL DEFAULT 1 CHECK (format=1),
  conflict boolean NOT NULL DEFAULT false,
  PRIMARY KEY(owner_id,chapter_id,request_id),
  UNIQUE(owner_id,chapter_id,revision),
  FOREIGN KEY(owner_id,chapter_id) REFERENCES novelkioku_private.chapters(owner_id,chapter_id)
);
CREATE TABLE nk_cipher.commits (
  owner_id uuid NOT NULL, chapter_id uuid NOT NULL, revision uuid NOT NULL,
  seq bigint NOT NULL CHECK (seq>0),
  digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY(owner_id,chapter_id,revision),
  UNIQUE(owner_id,chapter_id,seq),
  FOREIGN KEY(owner_id,chapter_id,revision) REFERENCES nk_cipher.requests(owner_id,chapter_id,revision)
);
ALTER TABLE nk_cipher.requests ADD FOREIGN KEY(owner_id,chapter_id,parent)
  REFERENCES nk_cipher.commits(owner_id,chapter_id,revision);
ALTER TABLE nk_cipher.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE nk_cipher.requests FORCE ROW LEVEL SECURITY;
ALTER TABLE nk_cipher.commits ENABLE ROW LEVEL SECURITY;
ALTER TABLE nk_cipher.commits FORCE ROW LEVEL SECURITY;
CREATE POLICY cipher_scope ON nk_cipher.requests TO nk_cipher_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY cipher_scope ON nk_cipher.commits TO nk_cipher_executor
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
REVOKE ALL ON nk_cipher.requests,nk_cipher.commits FROM PUBLIC,anon,authenticated,service_role,nk_publisher;
GRANT SELECT, INSERT ON nk_cipher.requests,nk_cipher.commits TO nk_cipher_executor;
GRANT UPDATE(conflict) ON nk_cipher.requests TO nk_cipher_executor;

CREATE FUNCTION nk_cipher.publish(op text, target uuid, ticket text, base uuid, size_bytes integer,
  wrapping bigint, signing bigint, proof text, checksum text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $body$
DECLARE
  actor uuid := nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  r nk_cipher.requests%ROWTYPE;
  latest nk_cipher.commits%ROWTYPE;
  stored text;
BEGIN
  IF actor IS NULL OR target IS NULL OR op IS NULL OR op NOT IN ('head','reserve','finish')
     OR NOT EXISTS (SELECT FROM novelkioku_private.chapters WHERE owner_id=actor AND chapter_id=target
                    AND current_revision_id IS NULL) THEN
    RAISE EXCEPTION 'CHAPTER_NOT_FOUND';
  END IF;
  -- All writers use this transaction-scoped chapter lock before observing the head.
  PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || target::text, 0));
  SELECT * INTO latest FROM nk_cipher.commits WHERE owner_id=actor AND chapter_id=target ORDER BY seq DESC LIMIT 1;
  IF op='head' THEN
    IF latest.revision IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO STRICT r FROM nk_cipher.requests WHERE revision=latest.revision;
    stored := latest.digest;
  ELSE
    IF ticket IS NULL OR ticket !~ '^[A-Za-z0-9_-]{1,128}$' THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
    SELECT * INTO r FROM nk_cipher.requests WHERE owner_id=actor AND chapter_id=target AND request_id=ticket;
    IF NOT FOUND THEN
      IF op<>'reserve' THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
      IF base IS DISTINCT FROM latest.revision THEN RAISE EXCEPTION 'REVISION_CONFLICT'; END IF;
      INSERT INTO nk_cipher.requests(owner_id,chapter_id,request_id,parent,kek,mac,fingerprint,bytes)
        VALUES(actor,target,ticket,base,wrapping,signing,proof,size_bytes) RETURNING * INTO r;
    END IF;
    IF r.parent IS DISTINCT FROM base OR r.bytes IS DISTINCT FROM size_bytes OR
       (r.mac IS NOT DISTINCT FROM signing AND r.fingerprint IS DISTINCT FROM proof) THEN
      RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH';
    END IF;
    SELECT digest INTO stored FROM nk_cipher.commits WHERE revision=r.revision AND owner_id=actor AND chapter_id=target;
    IF op='finish' THEN
      IF r.mac IS DISTINCT FROM signing OR r.kek IS DISTINCT FROM wrapping OR r.fingerprint IS DISTINCT FROM proof
         OR checksum IS NULL OR checksum !~ '^[0-9a-f]{64}$' OR (stored IS NOT NULL AND stored<>checksum)
        THEN RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH'; END IF;
      IF stored IS NULL AND NOT r.conflict THEN
        IF latest.revision IS DISTINCT FROM r.parent THEN
          UPDATE nk_cipher.requests SET conflict=true WHERE revision=r.revision;
          r.conflict := true;
        ELSE
          INSERT INTO nk_cipher.commits(owner_id,chapter_id,revision,seq,digest)
            VALUES(actor,target,r.revision,coalesce(latest.seq,0)+1,checksum);
          stored := checksum;
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN to_jsonb(r) || jsonb_build_object('digest',stored);
END
$body$;
REVOKE ALL ON FUNCTION nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text) TO nk_publisher;
GRANT CREATE ON SCHEMA nk_cipher TO nk_cipher_executor;
ALTER FUNCTION nk_cipher.publish(text,uuid,text,uuid,integer,bigint,bigint,text,text) OWNER TO nk_cipher_executor;
REVOKE CREATE ON SCHEMA nk_cipher FROM nk_cipher_executor;
REVOKE nk_cipher_executor FROM CURRENT_USER;
COMMIT;
