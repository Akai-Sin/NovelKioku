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

# Test the exact committed initial migration directly before the CLI history check.
migration="$root/supabase/migrations/20261212100105_initial_metadata.sql"
printf '%s  %s\n' 'b684e4b288be1c7119bcdc2646596073eed19b79e61ffaf535b06032fef363ef' "$migration" | sha256sum --check -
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

# Phase 03.2 one-time evidence: actual Supabase CLI migration history against
# this same disposable cluster. Never accept a caller-provided database URL.
# Until this point PostgreSQL used only the private Unix socket.
echo "SUPABASE_CLI_HISTORY_CHECK_BEGIN"
[[ "$(uname -m)" = x86_64 ]] || { echo "Unsupported CLI runner architecture" >&2; exit 1; }
archive="$work/supabase.tar.gz"
curl --fail --silent --show-error --location --retry 2 --connect-timeout 10 --max-time 180 \
  https://github.com/supabase/cli/releases/download/v3.6.0/supabase_3.6.0_linux_amd64.tar.gz \
  --output "$archive"
printf '%s  %s\n' 'cbba6a39960ff3b4ca8c8052c0ae41dd150d15f0fa50fe1d86e29e2e96890327' "$archive" | sha256sum --check -
mkdir -m 700 "$work/cli" "$work/cli-home" "$work/cli-project"
tar -xzf "$archive" -C "$work/cli" supabase

# Permit exactly one synthetic DB/role over IPv4 loopback, authenticated by
# an ephemeral SCRAM password. Keep the original private Unix socket for psql.
fixture_password="$(openssl rand -hex 24)"
psql_test -v fixture_password="$fixture_password" <<'SQL'
SET password_encryption = 'scram-sha-256';
ALTER ROLE postgres PASSWORD :'fixture_password';
SQL
printf '%s\n' 'local all all trust' \
  'host novelkioku_schema_test postgres 127.0.0.1/32 scram-sha-256' > "$work/data/pg_hba.conf"
"$bin/pg_ctl" -D "$work/data" -l "$work/server.log" -m fast -o "-h 127.0.0.1 -k '$work/socket' -p 55432" -w restart
# Verify the exact cluster through the TCP endpoint before invoking the CLI.
# The password is disposable and never printed intentionally.
actual_dir="$(PGPASSWORD="$fixture_password" "$bin/psql" -X -h 127.0.0.1 -p 55432 -U postgres -d novelkioku_schema_test -At -v ON_ERROR_STOP=1 -c 'SHOW data_directory')"
[[ "$actual_dir" = "$work/data" ]] || { echo "Unexpected local database target" >&2; exit 1; }
[[ "$(psql_test -At -c "SELECT to_regnamespace('novelkioku_private') IS NULL AND to_regnamespace('supabase_migrations') IS NULL")" = t ]] || {
  echo "Unexpected preexisting migration or application schema" >&2; exit 1;
}
db_url="postgresql://postgres:${fixture_password}@127.0.0.1:55432/novelkioku_schema_test?sslmode=disable"

run_cli() {
  (cd "$work/cli-project" && env -i PATH="$PATH" HOME="$work/cli-home" CI=true LC_ALL=C "$work/cli/supabase" "$@" </dev/null)
}
run_cli --version
run_cli init --help
run_cli init
mkdir -p "$work/cli-project/supabase/migrations"
cp "$migration" "$work/cli-project/supabase/migrations/"
run_cli migration up --help
run_cli migration list --help
# CLI v3 explicit database-URL target, hard-coded to the verified loopback cluster.
run_cli migration up --remote="$db_url" --yes
psql_test -f "$root/tests/sql/migration-history-checks.sql"
psql_test -f "$root/tests/sql/schema-draft-checks.sql"
run_cli migration up --remote="$db_url" --yes
psql_test -f "$root/tests/sql/migration-history-checks.sql"
run_cli migration list --remote="$db_url"
psql_test -f "$root/tests/sql/schema-draft-checks.sql"
echo "SUPABASE_CLI_HISTORY_CHECK_OK"
# Do not repair or delete migration history. EXIT cleanup destroys the entire
# disposable cluster, including the synthetic data, history and password.
