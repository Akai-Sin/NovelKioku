BEGIN;
-- The independent nk_reader login and password are provisioned outside migrations.
CREATE ROLE nk_catalog_call NOLOGIN NOINHERIT;
CREATE ROLE nk_catalog_owner NOLOGIN NOINHERIT;
GRANT nk_catalog_owner TO CURRENT_USER;
CREATE SCHEMA nk_catalog;
REVOKE ALL ON SCHEMA nk_catalog FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_catalog TO nk_catalog_call,nk_catalog_owner;
GRANT USAGE ON SCHEMA novelkioku_private TO nk_catalog_owner;
GRANT SELECT(owner_id,novel_id,title,source_ref) ON novelkioku_private.novels TO nk_catalog_owner;
GRANT SELECT(owner_id,novel_id,volume_id,position,title) ON novelkioku_private.volumes TO nk_catalog_owner;
GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref)
  ON novelkioku_private.chapters TO nk_catalog_owner;
ALTER TABLE novelkioku_private.novels FORCE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.volumes FORCE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.chapters FORCE ROW LEVEL SECURITY;
CREATE POLICY catalog_scope ON novelkioku_private.novels FOR SELECT TO nk_catalog_owner
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY catalog_scope ON novelkioku_private.volumes FOR SELECT TO nk_catalog_owner
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY catalog_scope ON novelkioku_private.chapters FOR SELECT TO nk_catalog_owner
  USING (owner_id = nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

CREATE FUNCTION nk_catalog.read_page(op text, novel uuid, volume uuid, page_size integer,
                                    after_id uuid, after_position integer)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET plan_cache_mode = force_custom_plan
AS $body$
DECLARE
  subject uuid := nullif(current_setting('novelkioku.verified_owner',true),'')::uuid;
  payload text;
BEGIN
  IF subject IS NULL OR current_setting('role') <> 'nk_catalog_call'
     OR current_setting('client_encoding') <> 'UTF8' THEN
    RAISE EXCEPTION 'CATALOG_DENIED';
  END IF;
  IF op = 'getNovel' AND novel IS NOT NULL AND volume IS NULL AND page_size IS NULL
     AND after_id IS NULL AND after_position IS NULL THEN
    SELECT json_build_object('ownerId',n.owner_id,'novelId',n.novel_id,'title',n.title,
                             'sourceRef',n.source_ref)::text INTO payload
      FROM novelkioku_private.novels n WHERE n.owner_id=subject AND n.novel_id=novel;
  ELSIF page_size IS NULL OR page_size NOT BETWEEN 1 AND 50 OR after_position <= 0 THEN
    RAISE EXCEPTION 'CATALOG_QUERY';
  ELSIF op='listNovels' AND novel IS NULL AND volume IS NULL AND after_position IS NULL THEN
    SELECT coalesce(json_agg(r ORDER BY r."novelId")::text,'[]') INTO payload FROM (
      SELECT n.owner_id AS "ownerId", n.novel_id AS "novelId", n.title, n.source_ref AS "sourceRef"
      FROM novelkioku_private.novels n
      WHERE n.owner_id=subject AND (after_id IS NULL OR n.novel_id>after_id)
      ORDER BY n.novel_id LIMIT page_size+1
    ) r;
  ELSIF op='listVolumes' AND novel IS NOT NULL AND volume IS NULL AND after_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM novelkioku_private.novels n
               WHERE n.owner_id=subject AND n.novel_id=novel) THEN
      SELECT coalesce(json_agg(r ORDER BY r.position)::text,'[]') INTO payload FROM (
        SELECT v.owner_id AS "ownerId", v.novel_id AS "novelId", v.volume_id AS "volumeId", v.position, v.title
        FROM novelkioku_private.volumes v
        WHERE v.owner_id=subject AND v.novel_id=novel AND v.position>coalesce(after_position,0)
        ORDER BY v.position LIMIT page_size+1
      ) r;
    END IF;
  ELSIF op='listChapters' AND novel IS NOT NULL AND volume IS NOT NULL AND after_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM novelkioku_private.volumes v JOIN novelkioku_private.novels n
               USING(owner_id,novel_id) WHERE v.owner_id=subject AND v.novel_id=novel AND v.volume_id=volume) THEN
      SELECT coalesce(json_agg(r ORDER BY r.position)::text,'[]') INTO payload FROM (
        SELECT c.owner_id AS "ownerId", c.novel_id AS "novelId", c.volume_id AS "volumeId",
               c.chapter_id AS "chapterId", c.position, c.title, c.source_ref AS "sourceRef"
        FROM novelkioku_private.chapters c
        WHERE c.owner_id=subject AND c.novel_id=novel AND c.volume_id=volume AND c.position>coalesce(after_position,0)
        ORDER BY c.position LIMIT page_size+1
      ) r;
    END IF;
  ELSE
    RAISE EXCEPTION 'CATALOG_QUERY';
  END IF;
  IF octet_length(payload)>524288 THEN RAISE EXCEPTION 'CATALOG_LIMIT'; END IF;
  RETURN coalesce(payload,'null');
END
$body$;
REVOKE ALL ON FUNCTION nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer)
  FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer) TO nk_catalog_call;
GRANT CREATE ON SCHEMA nk_catalog TO nk_catalog_owner;
ALTER FUNCTION nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer) OWNER TO nk_catalog_owner;
REVOKE CREATE ON SCHEMA nk_catalog FROM nk_catalog_owner;
REVOKE nk_catalog_owner FROM CURRENT_USER;
COMMIT;
