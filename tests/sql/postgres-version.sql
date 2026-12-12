-- Compare the upstream release independently of distribution build suffixes.
SELECT current_setting('server_version_num')::int AS actual_version \gset
SELECT format('%s.%s', :actual_version / 10000, :actual_version % 10000) AS release \gset
\echo PostgreSQL baseline :baseline / actual :release
SELECT :'baseline' = :'release' AS matches_baseline \gset
\if :matches_baseline
\else
  DO $$ BEGIN RAISE EXCEPTION 'PostgreSQL version differs from .postgres-version'; END $$;
\endif
