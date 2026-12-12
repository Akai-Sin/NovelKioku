BEGIN;
-- Provision nk_catalog_writer separately, with SET-only membership in nk_edit_call.
CREATE ROLE nk_edit_call NOLOGIN NOINHERIT;
CREATE ROLE nk_edit_owner NOLOGIN NOINHERIT;
GRANT nk_edit_owner TO CURRENT_USER;
CREATE SCHEMA nk_edit;
REVOKE ALL ON SCHEMA nk_edit FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT USAGE ON SCHEMA nk_edit TO nk_edit_call,nk_edit_owner;
GRANT USAGE ON SCHEMA novelkioku_private TO nk_edit_owner;

GRANT SELECT(owner_id,novel_id,title,source_ref), INSERT(owner_id,novel_id,title,source_ref),
  UPDATE(title,source_ref) ON novelkioku_private.novels TO nk_edit_owner;
CREATE POLICY edit_read ON novelkioku_private.novels FOR SELECT TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_create ON novelkioku_private.novels FOR INSERT TO nk_edit_owner
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_change ON novelkioku_private.novels FOR UPDATE TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

GRANT SELECT(owner_id,novel_id,volume_id,position,title), INSERT(owner_id,novel_id,volume_id,position,title),
  UPDATE(title) ON novelkioku_private.volumes TO nk_edit_owner;
CREATE POLICY edit_read ON novelkioku_private.volumes FOR SELECT TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_create ON novelkioku_private.volumes FOR INSERT TO nk_edit_owner
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_change ON novelkioku_private.volumes FOR UPDATE TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

GRANT SELECT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref), INSERT(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref),
  UPDATE(title,source_ref) ON novelkioku_private.chapters TO nk_edit_owner;
CREATE POLICY edit_read ON novelkioku_private.chapters FOR SELECT TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_create ON novelkioku_private.chapters FOR INSERT TO nk_edit_owner
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);
CREATE POLICY edit_change ON novelkioku_private.chapters FOR UPDATE TO nk_edit_owner
  USING (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid)
  WITH CHECK (owner_id=nullif(current_setting('novelkioku.verified_owner',true),'')::uuid);

CREATE FUNCTION nk_edit.mutate(op text, novel text, volume text, chapter text, slot integer,
  new_title text, new_source text, old_title text, old_source text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $body$
DECLARE
  subject text := current_setting('novelkioku.verified_owner',true);
  id_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  -- ECMAScript WhiteSpace and LineTerminator, including NBSP and BOM.
  blanks constant text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  creating boolean := op IN ('createNovel','createVolume','createChapter');
  book boolean := op IN ('createNovel','editNovel');
  part boolean := op IN ('createVolume','editVolume');
  item boolean := op IN ('createChapter','editChapter');
  actual_title text;
  actual_source text;
  actual_slot integer;
  field text;
BEGIN
  IF session_user<>'nk_catalog_writer' OR current_setting('role')<>'nk_edit_call'
    OR subject IS NULL OR subject !~ id_pattern OR current_setting('server_encoding')<>'UTF8'
    OR current_setting('client_encoding')<>'UTF8' THEN RAISE EXCEPTION 'EDIT_DENIED'; END IF;
  IF op IS NULL OR NOT (book OR part OR item) OR novel IS NULL OR novel !~ id_pattern
    OR (volume IS NULL)<>book OR volume !~ id_pattern
    OR (chapter IS NOT NULL)<>item OR chapter !~ id_pattern
    OR (slot IS NOT NULL)<>(creating AND NOT book) OR slot<1
    OR (old_title IS NULL)<>creating OR new_title IS NULL
    OR (part AND new_source IS NOT NULL) OR ((creating OR part) AND old_source IS NOT NULL)
    OR char_length(new_title)>512 OR char_length(old_title)>512
    OR octet_length(new_source)>2048 OR octet_length(old_source)>2048 THEN RETURN 'invalid'; END IF;
  FOREACH field IN ARRAY ARRAY[new_title,new_source,old_title,old_source] LOOP
    IF btrim(field,blanks)='' THEN RETURN 'invalid'; END IF;
  END LOOP;

  IF creating AND NOT book AND NOT EXISTS (SELECT 1 FROM novelkioku_private.novels
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid) THEN RETURN 'missing'; END IF;
  IF creating AND item AND NOT EXISTS (SELECT 1 FROM novelkioku_private.volumes
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid)
      THEN RETURN 'missing'; END IF;

  -- A conflicting insert waits for the winner. At READ COMMITTED the next
  -- statement sees its committed values, locked through this transaction.
  IF creating THEN
    IF book THEN
      INSERT INTO novelkioku_private.novels(owner_id,novel_id,title,source_ref)
        VALUES (subject::uuid,novel::uuid,new_title,new_source)
        ON CONFLICT DO NOTHING;
    ELSIF part THEN
      INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
        VALUES (subject::uuid,novel::uuid,volume::uuid,slot,new_title)
        ON CONFLICT DO NOTHING;
    ELSE
      INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref)
        VALUES (subject::uuid,novel::uuid,volume::uuid,chapter::uuid,slot,new_title,new_source)
        ON CONFLICT DO NOTHING;
    END IF;
    IF FOUND THEN RETURN 'created'; END IF;
  END IF;

  IF book THEN
    SELECT title,source_ref INTO actual_title,actual_source FROM novelkioku_private.novels
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid FOR UPDATE;
  ELSIF part THEN
    SELECT title,position INTO actual_title,actual_slot FROM novelkioku_private.volumes
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid FOR UPDATE;
  ELSE
    SELECT title,source_ref,position INTO actual_title,actual_source,actual_slot FROM novelkioku_private.chapters
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid
        AND chapter_id=chapter::uuid FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RETURN CASE WHEN creating THEN 'conflict' ELSE 'missing' END; END IF;
  IF creating THEN
    IF actual_title=new_title AND actual_source IS NOT DISTINCT FROM new_source
      AND actual_slot IS NOT DISTINCT FROM slot THEN RETURN 'replayed'; END IF;
    RETURN 'conflict';
  END IF;
  IF actual_title<>old_title OR actual_source IS DISTINCT FROM old_source THEN RETURN 'conflict'; END IF;
  IF actual_title=new_title AND actual_source IS NOT DISTINCT FROM new_source THEN RETURN 'unchanged'; END IF;
  IF book THEN
    UPDATE novelkioku_private.novels SET title=new_title,source_ref=new_source
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid;
  ELSIF part THEN
    UPDATE novelkioku_private.volumes SET title=new_title
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid;
  ELSE
    UPDATE novelkioku_private.chapters SET title=new_title,source_ref=new_source
      WHERE owner_id=subject::uuid AND novel_id=novel::uuid AND volume_id=volume::uuid AND chapter_id=chapter::uuid;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'EDIT_FAILED'; END IF;
  RETURN 'edited';
EXCEPTION WHEN unique_violation THEN RETURN 'conflict';
END
$body$;
REVOKE ALL ON FUNCTION nk_edit.mutate(text,text,text,text,integer,text,text,text,text)
  FROM PUBLIC,anon,authenticated,authenticator,service_role;
GRANT EXECUTE ON FUNCTION nk_edit.mutate(text,text,text,text,integer,text,text,text,text) TO nk_edit_call;
GRANT CREATE ON SCHEMA nk_edit TO nk_edit_owner;
ALTER FUNCTION nk_edit.mutate(text,text,text,text,integer,text,text,text,text) OWNER TO nk_edit_owner;
REVOKE CREATE ON SCHEMA nk_edit FROM nk_edit_owner;
REVOKE nk_edit_owner FROM CURRENT_USER;
COMMIT;
