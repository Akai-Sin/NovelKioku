BEGIN;
DO $$ BEGIN
  IF NOT ((current_database()='novelkioku_schema_test' AND to_regnamespace('supabase_migrations') IS NULL)
    OR (current_database()='postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL))
    OR to_regrole('nk_organizer') IS NOT NULL THEN
    RAISE EXCEPTION 'Fenced disposable stack required';
  END IF;
END $$;
DROP TRIGGER order_insert ON novelkioku_private.volumes;
DROP TRIGGER order_insert ON novelkioku_private.chapters;
DROP FUNCTION nk_order.lock_parent();
DROP FUNCTION nk_order.arrange(text,text,text,text);
DROP SCHEMA nk_order;
DROP POLICY order_read ON novelkioku_private.novels;
DROP POLICY order_read ON novelkioku_private.volumes;
DROP POLICY order_read ON novelkioku_private.chapters;
DROP POLICY order_slot ON novelkioku_private.volumes;
DROP POLICY order_slot ON novelkioku_private.chapters;
DROP POLICY order_default ON novelkioku_private.volumes;
REVOKE SELECT(owner_id,novel_id) ON novelkioku_private.novels FROM nk_order_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,position,title), INSERT(owner_id,novel_id,volume_id,position,title),
  UPDATE(position) ON novelkioku_private.volumes FROM nk_order_owner;
REVOKE SELECT(owner_id,novel_id,volume_id,chapter_id,position), UPDATE(position)
  ON novelkioku_private.chapters FROM nk_order_owner;
REVOKE USAGE ON SCHEMA novelkioku_private FROM nk_order_owner;
DROP ROLE nk_order_call,nk_order_owner;
DO $$ BEGIN
  IF to_regnamespace('nk_order') IS NOT NULL OR to_regrole('nk_order_call') IS NOT NULL
    OR to_regrole('nk_order_owner') IS NOT NULL THEN RAISE EXCEPTION 'Organizer remains'; END IF;
END $$;
SELECT current_database()='novelkioku_schema_test' AS standalone \gset
\if :standalone
  COMMIT;
\else
  ROLLBACK;
\endif
