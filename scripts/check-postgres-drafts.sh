#!/usr/bin/env bash
# Test only. Never use a configured or remote database. Create our own cluster.
set -euo pipefail
export LC_ALL=C
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSERVICE PGSERVICEFILE PGOPTIONS PGHOSTADDR PGSSLMODE PGCLIENTENCODING
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
bin="$(pg_config --bindir)"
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

# One-time CLI generation proof, until the reviewed migration is committed.
# Official v3.6.0 Linux x86-64 release archive, pinned by published SHA-256.
[[ "$(uname -m)" = x86_64 ]] || { echo "Unsupported CLI runner architecture" >&2; exit 1; }
archive="$work/supabase.tar.gz"
curl --fail --silent --show-error --location --retry 2 --connect-timeout 10 --max-time 180 \
  https://github.com/supabase/cli/releases/download/v3.6.0/supabase_3.6.0_linux_amd64.tar.gz \
  --output "$archive"
printf '%s  %s\n' 'cbba6a39960ff3b4ca8c8052c0ae41dd150d15f0fa50fe1d86e29e2e96890327' "$archive" | sha256sum --check -
mkdir "$work/cli"
tar -xzf "$archive" -C "$work/cli" supabase
migration="$(bash "$root/scripts/prepare-initial-migration.sh" "$work/cli/supabase" "$work/migration-work")"
printf 'NOVELKIOKU_MIGRATION_FILENAME %s\n' "$(basename "$migration")"
printf 'NOVELKIOKU_MIGRATION_SHA256 %s\n' "$(sha256sum "$migration" | cut -d ' ' -f 1)"
for iteration in 1 2; do
  echo "POSTGRES_SCHEMA_DRAFT_PASS_BEGIN $iteration"
  psql_test -f "$migration"
  psql_test -f "$root/tests/sql/schema-draft-checks.sql"
  psql_test -f "$root/tests/sql/schema-draft-rollback.sql"
  psql_test -c "DO \$\$ BEGIN IF to_regnamespace('novelkioku_private') IS NOT NULL THEN RAISE EXCEPTION 'Schema remains after rollback'; END IF; END \$\$;"
  echo "POSTGRES_SCHEMA_DRAFT_PASS_OK $iteration"
done
