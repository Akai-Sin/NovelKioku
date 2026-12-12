#!/usr/bin/env bash
# Generate the initial migration only in a fresh isolated directory.
# This script never links a Supabase project or performs a hosted operation.
set -euo pipefail
export LC_ALL=C
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ $# -ne 2 ]]; then
  echo "Usage: bash scripts/prepare-initial-migration.sh /absolute/path/to/supabase /absolute/path/to/new-workdir" >&2
  exit 1
fi
cli="$1"
work="$2"
[[ "$cli" = /* && -x "$cli" && "$work" = /* && ! -e "$work" ]] || {
  echo "Require an absolute executable and a new absolute work directory" >&2
  exit 1
}
mkdir -m 700 "$work"
mkdir -m 700 "$work/home"
# No access tokens, remote URL, linked project config, or inherited home.
run_cli() {
  (cd "$work" && env -i PATH="$PATH" HOME="$work/home" CI=true LC_ALL=C "$cli" "$@" </dev/null)
}
run_cli --version >&2
run_cli migration new --help >&2
run_cli migration new initial_metadata >&2
shopt -s nullglob
files=("$work"/supabase/migrations/*_initial_metadata.sql)
[[ "${#files[@]}" -eq 1 && -f "${files[0]}" ]] || {
  echo "Expected one CLI-generated migration" >&2
  exit 1
}
migration="${files[0]}"
[[ "$(basename "$migration")" =~ ^[0-9]{14}_initial_metadata\.sql$ ]] || {
  echo "Unexpected migration name" >&2
  exit 1
}
# Both reviewed drafts use top-level BEGIN/COMMIT. Merge into one atomic
# transaction and omit only the obsolete draft-only warning lines.
for draft in "$root/docs/schema/phase-03-core-draft.sql" "$root/docs/schema/phase-03-extension-draft.sql"; do
  [[ "$(grep -cx 'BEGIN;' "$draft")" -eq 1 && "$(grep -cx 'COMMIT;' "$draft")" -eq 1 ]] || {
    echo "Unexpected transaction structure: $draft" >&2
    exit 1
  }
done
{
  printf '%s\n' '-- Initial metadata schema. Synthetic content references only.' '-- Requires Supabase auth.users and standard roles. No API grants or RPCs.' 'BEGIN;'
  sed -e '/^BEGIN;$/d' -e '/^COMMIT;$/d' -e '/^-- DESIGN DRAFT ONLY/d' -e '/^-- Not a Supabase migration/d' "$root/docs/schema/phase-03-core-draft.sql"
  sed -e '/^BEGIN;$/d' -e '/^COMMIT;$/d' -e '/^-- DESIGN DRAFT ONLY/d' -e '/^-- Not a Supabase migration/d' "$root/docs/schema/phase-03-extension-draft.sql"
  printf '%s\n' 'COMMIT;'
} > "$migration"
printf '%s\n' "$migration"
