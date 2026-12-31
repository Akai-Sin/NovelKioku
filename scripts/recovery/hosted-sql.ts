import { rowsPerRelation, metadataBytes } from "./limits.ts";
// Static projections only. Never serialize a whole auth or session row.
export const columns = {
  settings: "singleton,fingerprint",
  administrator: "singleton,alias_hash,deadline,subject",
  profiles: "subject,display_name,avatar",
  readers: "id,name,verifier",
  personal: "subject,revision,content",
  reader_progress: "subject,book,story,revision,value",
  reader_sync: "subject,book,story,revision,value,read_ms,at_end",
  shelf: "subject,book",
  stories:
    "id,author,scope,head,title,chapters,visible,updated,cover,thumbnail,erasing,first_published_at",
  editions:
    "author,request,story,base,version,object_id,mac,bytes,checksum,created,cover_intent,writing_until,segment,discovery",
  erased_requests: "fingerprint,created,first_edition,owner_hash,reserved",
  chapter_releases: "story,chapter,ordinal,released",
  chapter_seen: "subject,story,through_release",
  story_meter: "month,reads",
  google_links: "subject,administrator,identity_key,display_box,binding_id",
  recovery: "principal,subject,administrator,verified,display_box",
  mail_budget: "address,reserved",
  identities: "id",
  stories_id_seq: "last_value,is_called",
  chapter_releases_released_seq: "last_value,is_called",
};
const entries = Object.entries(columns);
const source = (name: string) =>
  name === "identities" ? "auth.users" : "nk_accounts." + name;
const aggregate = (from: string) =>
  "coalesce((select jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text) from " +
  from +
  " r),'[]'::jsonb)";
export const query =
  "with bounded_payload as materialized (select jsonb_build_object(" +
  entries
    .map(
      ([name, fields]) =>
        "'" +
        name +
        "'," +
        aggregate("(select " + fields + " from " + source(name) + " limit " + (rowsPerRelation + 1) + ")"),
    )
    .join(",") +
  ")::text as snapshot where not exists(select from nk_accounts.recovery where busy is not null)) " +
  "select snapshot from bounded_payload where octet_length(snapshot) <= " + metadataBytes;

// Isolated Ubuntu schema drill. Confidential records must never reach CI.
export function drill(snapshot: string) {
  const hex = Buffer.from(snapshot).toString("hex");
  return (
    "begin; set local timezone='UTC'; create temp table payload as select convert_from(decode('" +
    hex +
    "','hex'),'UTF8')::jsonb as body;\n" +
    entries
      .map(([name, fields]) => {
        const table = "nk_stage_" + name;
        const expected = "(select body->'" + name + "' from pg_temp.payload)";
        return (
          "create temp table " +
          table +
          " as select " +
          fields +
          " from " +
          source(name) +
          " with no data;\n" +
          "insert into pg_temp." +
          table +
          " select * from jsonb_populate_recordset(null::pg_temp." +
          table +
          "," +
          expected +
          ");\n" +
          "do $$ begin if " +
          aggregate("pg_temp." + table) +
          " is distinct from " +
          expected +
          " then raise exception 'restore mismatch'; end if; end $$;"
        );
      })
      .join("\n") +
    "\nrollback;"
  );
}
if (
  typeof process !== "undefined" &&
  process.argv[1]?.endsWith("hosted-sql.ts")
) {
  if (process.argv[2] === "query")
    console.log("set timezone='UTC'; " + query + ";");
  else if (process.argv[2] === "fixture") {
    const { readFileSync } = await import("node:fs");
    const input = readFileSync(0, "utf8").trim();
    if (!input.startsWith("{")) throw Error("Missing fixture");
    console.log(drill(input));
  }
}
