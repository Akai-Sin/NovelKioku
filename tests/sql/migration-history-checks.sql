-- Check actual Supabase CLI history, not a simulated ledger.
DO $history$
BEGIN
  IF current_database() <> 'novelkioku_schema_test'
    AND NOT (current_database() = 'postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL) THEN
    RAISE EXCEPTION 'Disposable schema test database required';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations) <> 1
    OR NOT EXISTS (
      SELECT 1 FROM supabase_migrations.schema_migrations
      WHERE version = '20261212100105'
    ) THEN
    RAISE EXCEPTION 'Expected exactly one recorded initial migration';
  END IF;
  IF (SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'novelkioku_private' AND c.relkind = 'r') <> 11 THEN
    RAISE EXCEPTION 'Expected all eleven initial metadata tables';
  END IF;
END
$history$;
SELECT version FROM supabase_migrations.schema_migrations;
