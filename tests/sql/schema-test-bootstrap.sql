-- Minimal synthetic Supabase-shaped prerequisites; not Supabase Auth emulation.
DO $$ BEGIN
  IF current_database() <> 'novelkioku_schema_test' THEN
    RAISE EXCEPTION 'Disposable schema test database required';
  END IF;
END $$;
SELECT version();
CREATE ROLE authenticator NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE novelkioku_rls_probe NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
INSERT INTO auth.users (id) VALUES
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');
