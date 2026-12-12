-- Test-only rollback: never use against real data or a shared database.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'novelkioku_schema_test' THEN RAISE EXCEPTION 'Wrong database'; END IF;
  IF EXISTS (SELECT 1 FROM novelkioku_private.novels) THEN RAISE EXCEPTION 'Nonempty test schema'; END IF;
END $$;
ALTER TABLE novelkioku_private.novels DROP CONSTRAINT novel_cover_object_fk;
ALTER TABLE novelkioku_private.novels DROP COLUMN cover_object_id;
ALTER TABLE novelkioku_private.chapters DROP CONSTRAINT chapter_current_revision_fk;
DROP TABLE novelkioku_private.bookmarks;
DROP TABLE novelkioku_private.reading_progress;
DROP TABLE novelkioku_private.drafts;
DROP TABLE novelkioku_private.draft_objects;
DROP TABLE novelkioku_private.cover_objects;
DROP TABLE novelkioku_private.publish_requests;
DROP TABLE novelkioku_private.chapter_revisions;
DROP TABLE novelkioku_private.chapter_objects;
DROP TABLE novelkioku_private.chapters;
DROP TABLE novelkioku_private.volumes;
DROP TABLE novelkioku_private.novels;
DROP SCHEMA novelkioku_private;
COMMIT;
