#!/usr/bin/env bash
# CI only. Fresh CLI project, no linked target or hosted credentials.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true ]]
root="$(pwd)"
work="$(mktemp -d /tmp/nk-stack.XXXXXXXX)"
mkdir "$work/home" "$work/nkverify"
cd "$work/nkverify"
cli() {
  env -i PATH="$PATH" HOME="$work/home" CI=true "$work/supabase" "$@" </dev/null
}
cleanup() {
  for project in nkportable nkrestore nkverify; do
    if [[ -f "$work/$project/supabase/config.jsonc" ]]; then
      (cd "$work/$project" && cli stop --no-backup >/dev/null) || true
    fi
  done
  rm -rf -- "$work"
}
trap cleanup EXIT
curl -fsSL --retry 2 --max-time 180 \
  https://github.com/supabase/cli/releases/download/v3.6.0/supabase_3.6.0_linux_amd64.tar.gz \
  -o "$work/cli.tar.gz"
echo "cbba6a39960ff3b4ca8c8052c0ae41dd150d15f0fa50fe1d86e29e2e96890327  $work/cli.tar.gz" | sha256sum -c -
tar -xzf "$work/cli.tar.gz" -C "$work" supabase
cli init
# Disposable Auth only. Exercise actual expiry and anonymous-session rejection.
sed -i -e 's/"jwt_expiry": 3600/"jwt_expiry": 60/' \
  -e 's/"enable_anonymous_sign_ins": false/"enable_anonymous_sign_ins": true/' supabase/config.jsonc
sed -i '/"totp": {/,/}/s/"\(enroll_enabled\|verify_enabled\)": false/"\1": true/g' supabase/config.jsonc
grep -q '"jwt_expiry": 60,' supabase/config.jsonc
grep -q '"enable_anonymous_sign_ins": true' supabase/config.jsonc
grep -q '"enable_refresh_token_rotation": true' supabase/config.jsonc
# Keep Auth, gateway and PostgREST. Never print local credentials.
cli start -x realtime,imgproxy,mailpit,studio,edge-runtime,logflare,vector,supavisor > "$work/start.log"
sql() {
  docker exec -i supabase_db_nkverify psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 "$@"
}
sql -v baseline="$(cat "$root/.postgres-version")" < "$root/tests/sql/postgres-version.sql"
sql <<'SQL'
SELECT version();
DO $$ BEGIN
  IF current_setting('server_encoding') <> 'UTF8'
    OR current_setting('block_size') <> '8192'
    OR to_regnamespace('novelkioku_private') IS NOT NULL
    OR to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL
    OR EXISTS (SELECT FROM auth.users) THEN
    RAISE EXCEPTION 'Expected a clean local Supabase stack';
  END IF;
END $$;
CREATE ROLE novelkioku_rls_probe NOLOGIN;
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');
SQL

mkdir -p supabase/migrations
cp "$root"/supabase/migrations/2026121210*.sql supabase/migrations/
for pass in 1 2; do
  cli migration up
  {
    echo "CREATE TEMP TABLE nk_isolated_stack (id int);"
    cat "$root/tests/sql/migration-history-checks.sql" "$root/tests/sql/schema-draft-checks.sql"
  } | sql
  # Detect even a drop/recreate or rewrite of the ledger row on replay.
  snapshot="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'novelkioku_private.novels'::regclass::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then before="$snapshot"; else [[ "$before" == "$snapshot" ]]; fi
done
cli migration list
echo SUPABASE_HISTORY_REPLAY_OK
# Fail on private schema drift without printing the generated definitions.
cli gen types --lang typescript --schema novelkioku_private > "$work/private.ts"
(
  cd "$root"
  pnpm exec prettier --parser typescript < "$work/private.ts" > "$work/formatted.ts"
  cmp "$work/formatted.ts" src/infrastructure/postgres/database.types.ts
)
echo SUPABASE_PRIVATE_TYPES_OK
{
  echo "CREATE TEMP TABLE nk_isolated_stack (id int);"
  cat "$root/tests/sql/publication-rollback.sql" "$root/tests/sql/migration-history-checks.sql"
} | sql
node --conditions=react-server "$root/scripts/check-publication.ts" --stack
cli status -o env > "$work/status"
key="$(sed -n 's/^ANON_KEY="\(.*\)"$/\1/p' "$work/status")"
[[ -n "$key" ]] || { echo "Missing local anon key"; exit 1; }
NK_TEST_KEY="$key" node --conditions=react-server "$root/scripts/check-local-api.ts"
# Test the original plaintext fixtures only at their historical migration stage.
cp "$root/supabase/migrations/20261212170803_encrypted_publication.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803" ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text), 'nk_cipher.requests'::regclass::oid,
    'nk_cipher.commits'::regclass::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/cipher-rollback.sql"; } | sql
echo CIPHER_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261212203904_catalog_reads.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261212203904' AND cardinality(statements)>0")" == catalog_reads ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_catalog.read_page(text,uuid,uuid,integer,uuid,integer)'::regprocedure::oid,
    'nk_catalog_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
sql < "$root/tests/sql/catalog-plan.sql"
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/catalog-rollback.sql"; } | sql
echo CATALOG_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261212211044_catalog_writes.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261212211044' AND cardinality(statements)>0")" == catalog_writes ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_edit.mutate(text,text,text,text,integer,text,text,text,text)'::regprocedure::oid,
    'nk_edit_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/edit-rollback.sql"; } | sql
echo CATALOG_WRITE_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261212214340_catalog_ordering.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261212214340' AND cardinality(statements)>0")" == catalog_ordering ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_order.arrange(text,text,text,text)'::regprocedure::oid,
    'nk_order_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
sql < "$root/tests/sql/order-plan.sql"
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/order-rollback.sql"; } | sql
echo CATALOG_ORDER_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213033634_authenticated_chapter_read.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213033634' AND cardinality(statements)>0")" == authenticated_chapter_read ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_read.chapter_head(uuid,uuid,uuid)'::regprocedure::oid,
    'nk_read_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/reader-rollback.sql"; } | sql
echo READER_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213043005_encrypted_reading_progress.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/progress-checks.sql"
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213043005' AND cardinality(statements)>0")" == encrypted_reading_progress ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_progress.locate(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure::oid,
    'nk_progress_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/progress-rollback.sql"; } | sql
echo PROGRESS_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213052056_encrypted_bookmarks.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/bookmark-checks.sql"
  sql < "$root/tests/sql/progress-checks.sql"
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005,20261213052056" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213052056' AND cardinality(statements)>0")" == encrypted_bookmarks ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_book.manage(uuid,uuid,uuid,uuid,text,uuid,integer)'::regprocedure::oid,
    'nk_book_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/bookmark-rollback.sql"; } | sql
echo BOOKMARK_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213155150_studio_history.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/history-checks.sql"
  sql < "$root/tests/sql/bookmark-checks.sql"
  sql < "$root/tests/sql/progress-checks.sql"
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005,20261213052056,20261213155150" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213155150' AND cardinality(statements)>0")" == studio_history ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_history.inspect_revision(uuid,uuid,uuid,integer,bigint,uuid)'::regprocedure::oid,
    'nk_history_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/history-rollback.sql"; } | sql
echo STUDIO_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213172044_encrypted_drafts.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/draft-checks.sql"
  sql < "$root/tests/sql/history-checks.sql"
  sql < "$root/tests/sql/bookmark-checks.sql"
  sql < "$root/tests/sql/progress-checks.sql"
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005,20261213052056,20261213155150,20261213172044" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213172044' AND cardinality(statements)>0")" == encrypted_drafts ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_draft.manage(text,uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,bigint,bigint,text,text)'::regprocedure::oid,
    'nk_draft_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/draft-rollback.sql"; } | sql
echo DRAFT_HISTORY_REPLAY_ROLLBACK_OK
cp "$root/supabase/migrations/20261213215718_catalog_search.sql" supabase/migrations/
for pass in 1 2; do
  cli migration up
  sql < "$root/tests/sql/search-checks.sql"
  sql < "$root/tests/sql/draft-checks.sql"
  sql < "$root/tests/sql/history-checks.sql"
  sql < "$root/tests/sql/bookmark-checks.sql"
  sql < "$root/tests/sql/progress-checks.sql"
  sql < "$root/tests/sql/reader-checks.sql"
  sql < "$root/tests/sql/order-checks.sql"
  sql < "$root/tests/sql/edit-checks.sql"
  sql < "$root/tests/sql/catalog-checks.sql"
  sql < "$root/tests/sql/cipher-checks.sql"
  [[ "$(sql -Atc "SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations")" == "20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005,20261213052056,20261213155150,20261213172044,20261213215718" ]]
  [[ "$(sql -Atc "SELECT name FROM supabase_migrations.schema_migrations WHERE version='20261213215718' AND cardinality(statements)>0")" == catalog_search ]]
  ledger="$(sql -Atc "SELECT xmin, version, name, md5(statements::text),
    'nk_search.find_titles(text,text,uuid,uuid,integer,text)'::regprocedure::oid,
    'nk_search_owner'::regrole::oid FROM supabase_migrations.schema_migrations ORDER BY version")"
  if [[ "$pass" == 1 ]]; then first="$ledger"; else [[ "$first" == "$ledger" ]]; fi
done
cli migration list
sql < "$root/tests/sql/search-plan.sql"
{ echo "CREATE TEMP TABLE nk_isolated_stack (id int);"; cat "$root/tests/sql/search-rollback.sql"; } | sql
echo SEARCH_HISTORY_REPLAY_ROLLBACK_OK
cli gen types --lang typescript --schema nk_search > "$work/search.ts"
cli gen types --lang typescript --schema nk_draft > "$work/draft.ts"
cli gen types --lang typescript --schema nk_history > "$work/history.ts"
cli gen types --lang typescript --schema nk_book > "$work/book.ts"
cli gen types --lang typescript --schema nk_progress > "$work/progress.ts"
cli gen types --lang typescript --schema nk_read > "$work/head.ts"
cli gen types --lang typescript --schema nk_order > "$work/order.ts"
cli gen types --lang typescript --schema nk_edit > "$work/edit.ts"
cli gen types --lang typescript --schema nk_catalog > "$work/catalog.ts"
cli gen types --lang typescript --schema nk_cipher > "$work/cipher.ts"
(
  cd "$root"
  cp "$work/cipher.ts" cipher-generated.ts
  cp "$work/catalog.ts" catalog-generated.ts
  cp "$work/edit.ts" edit-generated.ts
  cp "$work/book.ts" book-generated.ts
  cp "$work/progress.ts" progress-generated.ts
  cp "$work/head.ts" head-generated.ts
  cp "$work/order.ts" order-generated.ts
  cp "$work/history.ts" history-generated.ts
  cp "$work/draft.ts" draft-generated.ts
  cp "$work/search.ts" search-generated.ts
  trap 'rm -f search-generated.ts draft-generated.ts history-generated.ts book-generated.ts progress-generated.ts head-generated.ts order-generated.ts edit-generated.ts catalog-generated.ts cipher-generated.ts cipher-contract.ts' EXIT
  cat > cipher-contract.ts <<'TS'
import type { Database } from "./cipher-generated.ts";
import type { Reservation, Commit, Arguments } from "./src/infrastructure/postgres/cipher-store.ts";
import type { Database as ReadDatabase } from "./catalog-generated.ts";
import type { CatalogArguments } from "./src/infrastructure/postgres/catalog.ts";
import type { Database as EditDatabase } from "./edit-generated.ts";
import type { MutationArguments } from "./src/infrastructure/postgres/catalog-writer.ts";
import type { Database as OrderDatabase } from "./order-generated.ts";
import type { OrderArguments } from "./src/infrastructure/postgres/catalog-order.ts";
import type { Database as HeadDatabase } from "./head-generated.ts";
import type { HeadArguments } from "./src/infrastructure/postgres/chapter-head.ts";
import type { Database as ProgressDB } from "./progress-generated.ts";
import type { ProgressArguments } from "./src/infrastructure/postgres/progress.ts";
import type { SavedProgress } from "./src/modules/reader/progress.ts";
import type { Database as BookDB } from "./book-generated.ts";
import type { BookmarkArguments, SavedBookmark } from "./src/modules/reader/bookmarks.ts";
import type { Database as HistoryDB } from "./history-generated.ts";
import type { HistoryArguments } from "./src/infrastructure/postgres/history.ts";
import type { Database as DraftDB } from "./draft-generated.ts";
import type { DraftArguments, DraftRow } from "./src/infrastructure/postgres/drafts.ts";
import type { Database as SearchDB } from "./search-generated.ts";
import type { SearchArguments } from "./src/infrastructure/postgres/search.ts";
type Search = SearchDB["nk_search"]["Functions"]["find_titles"];
type Draft = DraftDB["nk_draft"]["Functions"]["manage"];
type Inspect = HistoryDB["nk_history"]["Functions"]["inspect_revision"];
type Manage = BookDB["nk_book"]["Functions"]["manage"];
type Locate = ProgressDB["nk_progress"]["Functions"]["locate"];
type Head = HeadDatabase["nk_read"]["Functions"]["chapter_head"];
type Arrange = OrderDatabase["nk_order"]["Functions"]["arrange"];
type Mutation = EditDatabase["nk_edit"]["Functions"]["mutate"];
type ReadPage = ReadDatabase["nk_catalog"]["Functions"]["read_page"];
type D = Database["nk_cipher"];
type Exact<A,B> = [A,B] extends [B,A] ? true : false;
const check: [
  Exact<Search["Args"],SearchArguments>, Exact<Search["Returns"],string>,
  Exact<Draft["Args"],DraftArguments>, Exact<Draft["Returns"],string>,
  Exact<DraftDB["nk_draft"]["Tables"]["attempts"]["Row"],DraftRow>,
  Exact<Inspect["Args"],HistoryArguments>, Exact<Inspect["Returns"],string>,
  Exact<Manage["Args"],BookmarkArguments>, Exact<Manage["Returns"],string>,
  Exact<BookDB["nk_book"]["Tables"]["locations"]["Row"],SavedBookmark>,
  Exact<Locate["Args"],ProgressArguments>, Exact<Locate["Returns"],string>,
  Exact<ProgressDB["nk_progress"]["Tables"]["locations"]["Row"],SavedProgress>,
  Exact<Head["Args"],HeadArguments>, Exact<Head["Returns"],string>,
  Exact<D["Tables"]["requests"]["Row"],Reservation>,
  Exact<D["Tables"]["commits"]["Row"],Commit>,
  Exact<Arrange["Args"],OrderArguments>,
  Exact<Arrange["Returns"],string>,
  Exact<Mutation["Args"],MutationArguments>,
  Exact<Mutation["Returns"],string>,
  Exact<ReadPage["Args"],CatalogArguments>,
  Exact<ReadPage["Returns"],string>,
  Exact<D["Functions"]["publish"]["Args"],Arguments>
] = [true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true];
void check;
TS
  pnpm exec tsc --noEmit --incremental false
)
echo SEARCH_GENERATED_TYPES_OK
echo DRAFT_GENERATED_TYPES_OK
echo STUDIO_GENERATED_TYPES_OK
echo BOOKMARK_GENERATED_TYPES_OK
echo PROGRESS_GENERATED_TYPES_OK
echo READER_GENERATED_TYPES_OK
echo CIPHER_GENERATED_TYPES_OK
echo CATALOG_GENERATED_TYPES_OK
echo CATALOG_WRITE_GENERATED_TYPES_OK
echo CATALOG_ORDER_GENERATED_TYPES_OK
# A fresh single-generation key stays in the supervising shell, outside the artifacts.
offline="$(openssl rand -base64 32)"
# Keep interchange bytes in memory. Only FD 3 enters the shell variable.
exec 4>&1
mkdir -m 700 archives
supervised="$(printf '%s' "$offline" | base64 -d | NK_RECOVERY_ACTION=capture-verify NK_TEST_KEY="$key" timeout 100s node --max-old-space-size=256 --conditions=react-server "$root/scripts/check-encrypted.ts" 3>&1 1>&4)"
exec 4>&-
portable="${supervised%%.*}"
anchor="${supervised##*.}"
owner="${supervised#*.}"
sample="${owner#*.}"
sample="${sample%%.*}"
owner="${owner%%.*}"
unset supervised
[[ -n "$portable" && ${#portable} -le 8192 && ${#owner} == 36 && -n "$anchor" && ${#anchor} -le 1368 ]]
cli db advisors --type security --fail-on error
echo SUPABASE_ACCESS_OK

# Account gateway on the disposable source only, after legacy Auth fixtures.
sql < "$root/supabase/accounts/install.sql"
sql < "$root/supabase/accounts/install.sql"
for pass in 1 2; do
  sql < "$root/supabase/accounts/supabase/migrations/20261214170955_member_stories.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261215024943_story_covers.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261215170822_erase_story.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216012637_segmented_stories.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216201933_story_discovery.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261227071101_first_publication.sql"
  # The legacy owner isolation drill also finalizes stories through the current gateway.
  sql < "$root/supabase/accounts/supabase/migrations/20261216210116_reader_collections.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228051344_chapter_notices.sql"
done
account_test="$(openssl rand -hex 32)"
fingerprint="$(NK_ACCOUNT_TEST="$account_test" node -e 'const c=require("node:crypto");const proof=c.createHmac("sha256",process.env.NK_ACCOUNT_TEST).update("rpc\0v1").digest("hex");process.stdout.write(c.createHash("sha256").update(proof).digest("hex"))')"
sql -c "insert into nk_accounts.settings values (true,'$fingerprint')"
for pass in 1 2; do
  sql < "$root/supabase/accounts/supabase/migrations/20261214193046_persistent_admin_session.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228074703_recovery_email.sql"
done
old_password="$(openssl rand -hex 24)"
export NK_TEST_OLD="$old_password" NK_ACCOUNT_TEST="$account_test" NK_TEST_KEY="$key"
node --conditions=react-server "$root/scripts/check-accounts.ts"
[[ "$(sql -Atc 'select count(*) from nk_accounts.sessions')" == 1 ]]
[[ "$(sql -Atc "select count(*) from nk_accounts.sessions where renewable and expires > now()+interval '399 days'")" == 1 ]]
for pass in 1 2; do
  sql < "$root/supabase/accounts/supabase/migrations/20261214175447_single_admin.sql"
done
[[ "$(sql -Atc 'select count(*) from nk_accounts.sessions')" == 0 ]]
for pass in 1 2; do
  sql < "$root/supabase/accounts/supabase/migrations/20261215012251_administrator_profile.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216105316_reader_sync.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216151829_reading_recency.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216210116_reader_collections.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261216212628_reader_progress.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261227061422_clear_reading_history.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228075851_google_link.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228175042_account_display_addresses.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228175745_google_change.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228184824_session_devices.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228192637_factor_codes.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261229000716_daily_recovery_extensions.sql"
    sql < "$root/supabase/accounts/supabase/migrations/20261229020832_daily_backup_ownership.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228205211_lost_authenticator.sql"
  sql < "$root/supabase/accounts/supabase/migrations/20261228051344_chapter_notices.sql"
  [[ "$(sql -Atc "select bool_and(relrowsecurity and not has_table_privilege('anon',oid,'select') and not has_table_privilege('authenticated',oid,'insert')) from pg_class where oid in ('nk_accounts.chapter_releases'::regclass,'nk_accounts.chapter_seen'::regclass)")" == t ]]
  [[ "$(sql -Atc "select bool_and(relrowsecurity and not has_table_privilege('anon',oid,'select') and not has_table_privilege('authenticated',oid,'insert')) from pg_class where oid in ('nk_accounts.readers'::regclass,'nk_accounts.reader_sessions'::regclass,'nk_accounts.personal'::regclass,'nk_accounts.reader_progress'::regclass)")" == t ]]
  [[ "$(sql -Atc "select relrowsecurity and not has_table_privilege('anon','nk_accounts.reader_sync','select') and not has_table_privilege('authenticated','nk_accounts.reader_sync','insert') from pg_class where oid='nk_accounts.reader_sync'::regclass")" == t ]]
done
sql < "$root/tests/sql/recovery-email.sql"
sql < "$root/tests/sql/session-devices.sql"
sql < "$root/tests/sql/factor-codes.sql"
# Only synthetic rows from the disposable project enter this pipeline.
node "$root/scripts/recovery/hosted-sql.ts" query | sql -qAt |
  node "$root/scripts/recovery/hosted-sql.ts" fixture | sql -q
alias_hash="$(node --conditions=react-server "$root/scripts/check-admin.ts" alias)"
[[ "$alias_hash" =~ ^[0-9a-f]{64}$ ]]
sql -c "insert into nk_accounts.administrator(alias_hash) values('$alias_hash')"
NK_RECOVERY_ADMIN="$(sed -n 's/^SERVICE_ROLE_KEY="\(.*\)"$/\1/p' "$work/status")" node --conditions=react-server "$root/scripts/check-admin.ts" verify
unset old_password NK_TEST_OLD NK_ACCOUNT_TEST NK_TEST_KEY alias_hash
unset account_test fingerprint


# Keep the fenced source volumes offline during the independent drill.
loss="$(node -p 'Number(process.hrtime.bigint()/1000000n)')"
cli stop > "$work/source-stop.log"
unset key
mkdir "$work/nkrestore"
cd "$work/nkrestore"
cli init
cli start -x realtime,imgproxy,mailpit,studio,edge-runtime,logflare,vector,supavisor > "$work/restore-start.log"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -v baseline="$(cat "$root/.postgres-version")" < "$root/tests/sql/postgres-version.sql"
mkdir -p supabase/migrations
cp "$root"/supabase/migrations/*.sql supabase/migrations/
cli migration up
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/reader-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/bookmark-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/history-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/draft-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/search-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/progress-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/cipher-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/catalog-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/edit-checks.sql"
docker exec -i supabase_db_nkrestore psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/order-checks.sql"
cli status -o env > "$work/restore-status"
anon="$(sed -n 's/^ANON_KEY="\(.*\)"$/\1/p' "$work/restore-status")"
admin="$(sed -n 's/^SERVICE_ROLE_KEY="\(.*\)"$/\1/p' "$work/restore-status")"
[[ -n "$anon" && -n "$admin" ]]
mkdir -m 700 archives
{ printf '%s' "$offline" | base64 -d; printf '%s' "$anchor" | base64 -d; } | NK_SAMPLE="$sample" NK_LOSS="$loss" NK_RETENTION_DRILL=synthetic-only NK_RECOVERY_ACTION=verify-stage NK_TEST_KEY="$anon" NK_TARGET_ADMIN="$admin" \
  timeout 100s node --max-old-space-size=256 --conditions=react-server "$root/scripts/recovery/restore.ts"
NK_TEST_KEY="$anon" NK_TARGET_ADMIN="$admin" \
  timeout 80s node --max-old-space-size=256 --conditions=react-server "$root/scripts/recovery/hosted-check.ts" isolated
unset offline anchor anon admin

# A third blank project receives only the synthetic owner ID and interchange.
cli stop > "$work/restore-stop.log"
mkdir "$work/nkportable"
cd "$work/nkportable"
cli init
cli start -x realtime,storage-api,imgproxy,mailpit,studio,edge-runtime,logflare,vector,supavisor > "$work/portable-start.log"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -v baseline="$(cat "$root/.postgres-version")" < "$root/tests/sql/postgres-version.sql"
mkdir -p supabase/migrations
cp "$root"/supabase/migrations/*.sql supabase/migrations/
cli migration up
timeout 110s node --max-old-space-size=256 "$root/scripts/benchmark-postgres.ts"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/reader-checks.sql"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/bookmark-checks.sql"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/history-checks.sql"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/draft-checks.sql"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/search-checks.sql"
docker exec -i supabase_db_nkportable psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$root/tests/sql/progress-checks.sql"
cli status -o env > "$work/portable-status"
anon="$(sed -n 's/^ANON_KEY="\(.*\)"$/\1/p' "$work/portable-status")"
admin="$(sed -n 's/^SERVICE_ROLE_KEY="\(.*\)"$/\1/p' "$work/portable-status")"
[[ -n "$anon" && -n "$admin" && -n "$owner" ]]
printf '%s' "$portable" | base64 -d | NK_TEST_KEY="$anon" NK_TARGET_ADMIN="$admin" NK_SYNTHETIC_OWNER="$owner" \
  timeout 100s node --max-old-space-size=256 --conditions=react-server "$root/scripts/recovery/roundtrip.ts"
unset portable
NK_TEST_KEY="$anon" NK_TARGET_ADMIN="$admin" timeout 120s node --max-old-space-size=256 --conditions=react-server "$root/scripts/recovery/benchmark-service.ts"
unset anon admin owner
echo PHASE_10_INTEGRATION_OK
