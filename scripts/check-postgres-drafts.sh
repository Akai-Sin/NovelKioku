#!/usr/bin/env bash
# Test only. Never use a configured or remote database. Create our own cluster.
set -euo pipefail
export LC_ALL=C
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSERVICE PGSERVICEFILE PGOPTIONS PGHOSTADDR PGSSLMODE PGCLIENTENCODING
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if command -v initdb >/dev/null; then
  bin="$(dirname "$(command -v initdb)")"
else
  bin="$(pg_config --bindir)"
fi
for cmd in initdb pg_ctl psql createdb; do
  test -x "$bin/$cmd" || { echo "Missing PostgreSQL tool: $cmd" >&2; exit 1; }
done
work="$(mktemp -d /tmp/novelkioku-pg.XXXXXXXX)"
cleanup() {
  if [[ -f "$work/data/postmaster.pid" ]]; then
    "$bin/pg_ctl" -D "$work/data" -m immediate -w stop >/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
mkdir -m 700 "$work/socket"
"$bin/initdb" -D "$work/data" -U postgres --auth=trust --no-locale --encoding=UTF8 >/dev/null
"$bin/pg_ctl" -D "$work/data" -l "$work/server.log" -o "-h '' -k '$work/socket' -p 55432" -w start
# Private Unix socket, no TCP, fixed synthetic database and role; no project credentials.
conn=(-h "$work/socket" -p 55432 -U postgres)
"$bin/createdb" "${conn[@]}" novelkioku_schema_test
psql_test() {
  "$bin/psql" -X "${conn[@]}" -d novelkioku_schema_test -v ON_ERROR_STOP=1 "$@"
}
psql_test -f "$root/tests/sql/schema-test-bootstrap.sql"
psql_test -v baseline="$(cat "$root/.postgres-version")" -f "$root/tests/sql/postgres-version.sql"

# Test the exact committed initial migration directly before the CLI history check.
migration="$root/supabase/migrations/20261212100105_initial_metadata.sql"
printf '%s  %s\n' 'b684e4b288be1c7119bcdc2646596073eed19b79e61ffaf535b06032fef363ef' "$migration" | sha256sum --check -
printf 'NOVELKIOKU_MIGRATION_FILENAME %s\n' "$(basename "$migration")"
printf 'NOVELKIOKU_MIGRATION_SHA256 %s\n' "$(sha256sum "$migration" | cut -d ' ' -f 1)"
for iteration in 1 2; do
  echo "POSTGRES_SCHEMA_DRAFT_PASS_BEGIN $iteration"
  psql_test -f "$migration"
  psql_test -f "$root/supabase/migrations/20261212105132_durable_publication.sql"
  psql_test -f "$root/tests/sql/schema-draft-checks.sql"
  psql_test -f "$root/supabase/migrations/20261212170803_encrypted_publication.sql"
  psql_test -f "$root/tests/sql/cipher-checks.sql"
  psql_test -f "$root/supabase/migrations/20261212203904_catalog_reads.sql"
  psql_test -f "$root/tests/sql/catalog-checks.sql"
  psql_test -f "$root/tests/sql/catalog-plan.sql"
  psql_test -f "$root/supabase/migrations/20261212211044_catalog_writes.sql"
  psql_test -f "$root/tests/sql/edit-checks.sql"
  psql_test -f "$root/tests/sql/catalog-checks.sql"
  psql_test -f "$root/tests/sql/cipher-checks.sql"
  psql_test -f "$root/supabase/migrations/20261212214340_catalog_ordering.sql"
  psql_test -f "$root/tests/sql/order-checks.sql"
  psql_test -f "$root/tests/sql/order-plan.sql"
  psql_test -f "$root/tests/sql/edit-checks.sql"
  psql_test -f "$root/tests/sql/catalog-checks.sql"
  psql_test -f "$root/tests/sql/cipher-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213033634_authenticated_chapter_read.sql"
  psql_test -f "$root/tests/sql/reader-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213043005_encrypted_reading_progress.sql"
  psql_test -f "$root/tests/sql/progress-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213052056_encrypted_bookmarks.sql"
  psql_test -f "$root/tests/sql/bookmark-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213155150_studio_history.sql"
  psql_test -f "$root/tests/sql/history-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213172044_encrypted_drafts.sql"
  psql_test -f "$root/tests/sql/draft-checks.sql"
  psql_test -f "$root/supabase/migrations/20261213215718_catalog_search.sql"
  psql_test -f "$root/tests/sql/search-checks.sql"
  psql_test -f "$root/tests/sql/search-plan.sql"
  psql_test -f "$root/tests/sql/search-rollback.sql"
  psql_test -f "$root/tests/sql/draft-rollback.sql"
  psql_test -f "$root/tests/sql/history-rollback.sql"
  psql_test -f "$root/tests/sql/bookmark-rollback.sql"
  psql_test -f "$root/tests/sql/progress-rollback.sql"
  psql_test -f "$root/tests/sql/reader-rollback.sql"
  psql_test -f "$root/tests/sql/order-rollback.sql"
  psql_test -f "$root/tests/sql/edit-rollback.sql"
  psql_test -f "$root/tests/sql/catalog-rollback.sql"
  psql_test -f "$root/tests/sql/cipher-rollback.sql"
  psql_test -f "$root/tests/sql/publication-rollback.sql"
  psql_test -f "$root/tests/sql/schema-draft-rollback.sql"
  psql_test -c "DO \$\$ BEGIN IF to_regnamespace('novelkioku_private') IS NOT NULL THEN RAISE EXCEPTION 'Schema remains after rollback'; END IF; END \$\$;"
  echo "POSTGRES_SCHEMA_DRAFT_PASS_OK $iteration"
done
