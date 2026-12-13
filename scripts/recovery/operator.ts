import { execFileSync } from "node:child_process";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";
import { check, validate, type Catalog } from "./catalog.ts";
import { canonical } from "./archive.ts";

export const target = (statement:string) => isolated("nkrestore",statement);
export const interchange = (statement:string) => isolated("nkportable",statement);

function isolated(project:"nkrestore"|"nkportable",statement: string) {
  check(process.env.GITHUB_ACTIONS === "true");
  try {
    return execFileSync("docker",["exec","-i","supabase_db_"+project,"psql","-XqAt",
      "-v","ON_ERROR_STOP=1","-U","supabase_admin","-d","postgres"],{
      input:statement,encoding:"utf8",stdio:"pipe",timeout:15000,maxBuffer:1024*1024,
    }).trim();
  } catch {
    throw new Error("TARGET_SQL_FAILED");
  }
}

const tables = [
  ["novels","novelkioku_private.novels","novel_id"],
  ["volumes","novelkioku_private.volumes","novel_id,position"],
  ["chapters","novelkioku_private.chapters","chapter_id"],
  ["requests","nk_cipher.requests","chapter_id,revision"],
  ["commits","nk_cipher.commits","chapter_id,seq"],
  ["progress","nk_progress.locations","chapter_id"],
  ["bookmarks","nk_book.locations","bookmark_id"],
  ["drafts","nk_draft.attempts","chapter_id,draft_id,expected,request_id"],
] as const;
const excluded = ["chapter_objects","chapter_revisions","publish_requests","draft_objects",
  "drafts","cover_objects","reading_progress","bookmarks"];
function projection(owner: string) {
  check(isRevisionId(owner));
  const where = " WHERE owner_id='" + owner + "'";
  const values = tables.map(([name,table,order]) =>
    `'${name}',coalesce((SELECT jsonb_agg(t) FROM (SELECT * FROM ${table}${where} ORDER BY ${order} LIMIT 65) t),'[]')`);
  const counts = tables.map(([,table]) => `(SELECT count(*) FROM (SELECT 1 FROM ${table}${where} LIMIT 65) z)`);
  const unsupported = excluded.map(name => `EXISTS(SELECT FROM novelkioku_private.${name}${where})`);
  return `jsonb_build_object(${values.join(",")},'counts',jsonb_build_array(${counts.join(",")}),
    'unsupported',${unsupported.join(" OR ")},
    'heads',coalesce((SELECT jsonb_agg((SELECT revision FROM nk_cipher.commits m WHERE m.owner_id=c.owner_id
      AND m.chapter_id=c.chapter_id ORDER BY seq DESC LIMIT 1) ORDER BY c.chapter_id)
      FROM (SELECT * FROM novelkioku_private.chapters${where} ORDER BY chapter_id LIMIT 65) c),'[]'))`;
}

const fence = `SET LOCAL statement_timeout='5s';
  SET LOCAL timezone='UTC';
  DO $$ BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('nk_server','nk_reader','nk_catalog_writer','nk_organizer','nk_chapter_reader','nk_progress_login','nk_book_login','nk_history_login','nk_draft_login','nk_search_login'))
      OR EXISTS (SELECT FROM pg_stat_activity WHERE usename IN ('nk_server','nk_reader','nk_catalog_writer','nk_organizer','nk_chapter_reader','nk_progress_login','nk_book_login','nk_history_login','nk_draft_login','nk_search_login'))
      OR (SELECT string_agg(version,',' ORDER BY version) FROM supabase_migrations.schema_migrations)
         IS DISTINCT FROM '20261212100105,20261212105132,20261212170803,20261212203904,20261212211044,20261212214340,20261213033634,20261213043005,20261213052056,20261213155150,20261213172044,20261213215718'
    THEN RAISE EXCEPTION 'Expected fenced generation'; END IF;
  END $$;`;

export function snapshot(sql: (s: string) => string, owner: string) {
  const data: unknown = JSON.parse(sql(`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
    ${fence} SELECT ${projection(owner)}; COMMIT;`));
  validate(data,owner);
  return data;
}

export function empty() {
  const relations = [...tables.map(([,table]) => table),...excluded.map(t => "novelkioku_private."+t)];
  check(target(`BEGIN; ${fence} SELECT ${relations.map(t => "EXISTS(SELECT FROM "+t+")").join(" OR ")}; COMMIT;`) === "f");
}

// Only validated metadata, never keys or chapter bodies. Encode as hex to keep data outside SQL syntax.
function literal(value: unknown) {
  return "convert_from(decode('" + Buffer.from(canonical(value)).toString("hex") + "','hex'),'UTF8')::jsonb";
}
export function normalize(catalog:Catalog):Catalog {
  if(!catalog.progress) catalog={...catalog,progress:[],counts:[...catalog.counts,0]};
  if(!catalog.bookmarks) catalog={...catalog,bookmarks:[],counts:[...catalog.counts,0]};
  return catalog.drafts ? catalog : {...catalog,drafts:[],counts:[...catalog.counts,0]};
}
export function stage(owner: string, catalog: Catalog, interrupt = false) {
  validate(catalog,owner);
  catalog=normalize(catalog);
  empty();
  const statements: string[] = [];
  function insert(table: string, row: unknown) {
    statements.push(`INSERT INTO ${table} SELECT * FROM jsonb_populate_record(NULL::${table},${literal(row)});`);
  }
  for (const name of ["novels","volumes","chapters"] as const) {
    for (const row of catalog[name]) insert("novelkioku_private."+name,row);
  }
  const reserved = new Map(catalog.requests.map(r => [r.revision,r]));
  for (const commit of catalog.commits) {
    const request = reserved.get(commit.revision);
    check(request);
    insert("nk_cipher.requests",request);
    insert("nk_cipher.commits",commit);
    reserved.delete(commit.revision);
  }
  for (const row of reserved.values()) insert("nk_cipher.requests",row);
  for(const row of catalog.progress??[]) insert("nk_progress.locations",row);
  for(const row of catalog.bookmarks??[]) insert("nk_book.locations",row);
  for(const row of catalog.drafts??[]) insert("nk_draft.attempts",row);
  target(`BEGIN; ${fence}
    LOCK TABLE novelkioku_private.novels,novelkioku_private.volumes,novelkioku_private.chapters,
      nk_cipher.requests,nk_cipher.commits,nk_progress.locations,nk_book.locations,nk_draft.attempts IN ACCESS EXCLUSIVE MODE;
    ${statements.join("\n")}
    DO $$ BEGIN IF ${projection(owner)} IS DISTINCT FROM ${literal(catalog)}
      THEN RAISE EXCEPTION 'Projection mismatch'; END IF; END $$;
    ${interrupt ? "SELECT 1/0;" : ""}
    COMMIT;`);
}
