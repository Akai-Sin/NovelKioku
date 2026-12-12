-- Check actual Supabase CLI history, not a simulated ledger.
DO $history$
BEGIN
  IF current_database() <> 'novelkioku_schema_test'
    AND NOT (current_database() = 'postgres' AND to_regclass('pg_temp.nk_isolated_stack') IS NOT NULL) THEN
    RAISE EXCEPTION 'Disposable schema test database required';
  END IF;
  IF (SELECT array_agg(version::text ORDER BY version) FROM supabase_migrations.schema_migrations)
      IS DISTINCT FROM ARRAY['20261212100105','20261212105132'] THEN
    RAISE EXCEPTION 'Expected exactly the initial and publication migrations';
  END IF;
  IF (SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'novelkioku_private' AND c.relkind = 'r') <> 11 THEN
    RAISE EXCEPTION 'Expected all eleven initial metadata tables';
  END IF;
END
$history$;
SELECT version FROM supabase_migrations.schema_migrations;
