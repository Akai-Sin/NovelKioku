import type { SavedBookmark } from "../../src/modules/reader/bookmarks.ts";
import { validSaved, type SavedProgress } from "../../src/modules/reader/progress.ts";
import type { Database } from "../../src/infrastructure/postgres/database.types.ts";
import type { Reservation, Commit } from "../../src/infrastructure/postgres/cipher-store.ts";
import { version } from "../../src/infrastructure/postgres/envelope.ts";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";

type Tables = Database["novelkioku_private"]["Tables"];
export type Catalog = {
  novels: Tables["novels"]["Row"][];
  volumes: Tables["volumes"]["Row"][];
  chapters: Tables["chapters"]["Row"][];
  requests: Reservation[];
  commits: Commit[];
  bookmarks?:SavedBookmark[];
  progress?:SavedProgress[];
  heads: (string | null)[];
  counts: number[];
  unsupported: boolean;
};
export function check(value: unknown): asserts value {
  if (!value) throw new Error("RECOVERY_REJECTED");
}
export function fields(row: unknown, names: string): asserts row is Record<string, unknown> {
  check(row && typeof row === "object" && !Array.isArray(row) &&
    Object.keys(row).sort().join(" ") === names.split(" ").sort().join(" ") &&
    names.split(" ").every(key => Object.hasOwn(row, key)));
}
export const hash = (v: unknown) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export const maxTotal = 8 * 1024 * 1024;
const position = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 2147483647;
const text = (v: unknown, max: number) => typeof v === "string" && v.isWellFormed() && !v.includes("\0") &&
  v.trim().length > 0 && [...v].length <= max;
const provenance = (v: unknown) => v === null || (typeof v === "string" && text(v,2048) && Buffer.byteLength(v) <= 2048);
function unique(set: Set<string>, value: string) {
  check(!set.has(value));
  set.add(value);
}

// JSON boundary. All fields are checked before any operator writes or object reads.
export function validate(data: unknown, owner: string): asserts data is Catalog {
  check(Buffer.byteLength(JSON.stringify(data)) <= 1024*1024);
  const extended=!!data && Object.hasOwn(data,"progress");
  const marked=!!data && Object.hasOwn(data,"bookmarks");
  check(!marked || extended);
  fields(data,"novels volumes chapters requests commits heads counts unsupported"+(extended?" progress":"")+(marked?" bookmarks":""));
  check(isRevisionId(owner) && data.unsupported === false && Array.isArray(data.counts) &&
    data.counts.length === (marked?7:extended?6:5) && Array.isArray(data.heads));
  const rows = [data.novels,data.volumes,data.chapters,data.requests,data.commits];
  const counts: unknown[] = data.counts;
  for (const [i,list] of rows.entries()) {
    check(Array.isArray(list) && list.length <= 64 && list.length === counts[i]);
    for (const row of list) check(row && row.owner_id === owner);
  }
  check(Array.isArray(data.novels) && Array.isArray(data.volumes) && Array.isArray(data.chapters) &&
    Array.isArray(data.requests) && Array.isArray(data.commits) && data.heads.length === data.chapters.length);
  const novels = new Set<string>(), volumes = new Set<string>(), chapters = new Set<string>();
  const identities = new Set<string>(), slots = new Set<string>(), sources = new Set<string>();
  for (const n of data.novels) {
    fields(n,"owner_id novel_id title created_at source_ref cover_object_id");
    check(isRevisionId(n.novel_id) && text(n.title,512) && provenance(n.source_ref) && n.cover_object_id === null &&
      typeof n.created_at === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?\+00:00$/.test(n.created_at) &&
      Number.isFinite(Date.parse(n.created_at)));
    unique(novels,n.novel_id);
    if (n.source_ref !== null) unique(sources,"n/"+String(n.source_ref));
  }
  for (const v of data.volumes) {
    fields(v,"owner_id novel_id volume_id position title");
    check(isRevisionId(v.novel_id) && novels.has(v.novel_id) && isRevisionId(v.volume_id) &&
      position(v.position) && text(v.title,512));
    unique(volumes,v.novel_id + "/" + v.volume_id);
    unique(slots,v.novel_id + "/" + v.position);
  }
  for (const c of data.chapters) {
    fields(c,"owner_id novel_id volume_id chapter_id position title source_ref current_revision_id");
    check(isRevisionId(c.novel_id) && isRevisionId(c.volume_id) && volumes.has(c.novel_id + "/" + c.volume_id) &&
      isRevisionId(c.chapter_id) && position(c.position) && text(c.title,512) &&
      provenance(c.source_ref) && c.current_revision_id === null);
    unique(chapters,c.chapter_id);
    unique(slots,c.novel_id + "/" + c.volume_id + "/" + c.position);
    if (c.source_ref !== null) unique(sources,c.novel_id + "/" + String(c.source_ref));
  }
  let total = 0;
  const requests = new Map<string,{ chapter: string; parent: string | null; conflict: boolean }>();
  for (const r of data.requests) {
    fields(r,"owner_id chapter_id request_id revision object_id parent kek mac fingerprint bytes format conflict");
    check(isRevisionId(r.chapter_id) && chapters.has(r.chapter_id) && isRevisionId(r.revision) && isRevisionId(r.object_id) &&
      (r.parent === null || isRevisionId(r.parent)) && typeof r.request_id === "string" &&
      /^[A-Za-z0-9_-]{1,128}$/.test(r.request_id) && version(r.kek) && version(r.mac) && hash(r.fingerprint) &&
      r.format === 1 && typeof r.bytes === "number" && Number.isInteger(r.bytes) && r.bytes >= 82 &&
      r.bytes <= 2097234 && typeof r.conflict === "boolean");
    total += r.bytes;
    check(total <= maxTotal);
    unique(identities,r.object_id);
    unique(identities,r.revision);
    unique(identities,r.chapter_id + "/" + r.request_id);
    requests.set(r.revision,{ chapter:r.chapter_id, parent:r.parent, conflict:r.conflict });
  }
  const committed = new Set<string>(), last = new Map<string,string>(), seq = new Map<string,number>();
  for (const c of data.commits) {
    fields(c,"owner_id chapter_id revision seq digest");
    check(isRevisionId(c.revision) && isRevisionId(c.chapter_id) && hash(c.digest));
    const r = requests.get(c.revision);
    check(r && !r.conflict && r.chapter === c.chapter_id && (last.get(c.chapter_id) ?? null) === r.parent &&
      c.seq === (seq.get(c.chapter_id) ?? 0) + 1);
    unique(committed,c.revision);
    last.set(c.chapter_id,c.revision);
    seq.set(c.chapter_id,c.seq);
  }
  for (const r of requests.values()) {
    if (r.parent !== null) check(committed.has(r.parent) && requests.get(r.parent)?.chapter === r.chapter);
    if (r.conflict) check((last.get(r.chapter) ?? null) !== r.parent);
  }
  if (extended) {
    check(Array.isArray(data.progress) && data.progress.length<=64 && data.progress.length===counts[5]);
    const seen=new Set<string>();
    for(const entry of data.progress) {
      const row:SavedProgress=entry;
      fields(row,"owner_id chapter_id revision locator_version byte_offset row_version saved_at");
      check(validSaved(row) && row.owner_id===owner && committed.has(row.revision) &&
        requests.get(row.revision)?.chapter===row.chapter_id);
      unique(seen,row.chapter_id);
    }
  }
  if(marked) {
    check(Array.isArray(data.bookmarks) && data.bookmarks.length<=64 && data.bookmarks.length===counts[6]);
    const ids=new Set<string>(),points=new Set<string>(),sizes=new Map<string,number>();
    for(const entry of data.bookmarks) {
      const row:SavedBookmark=entry;
      fields(row,"owner_id chapter_id revision locator_version byte_offset bookmark_id saved_at");
      check(isRevisionId(row.bookmark_id) && validSaved({...row,row_version:1}) && row.owner_id===owner &&
        committed.has(row.revision) && requests.get(row.revision)?.chapter===row.chapter_id);
      unique(ids,row.bookmark_id);
      unique(points,row.revision+"/"+row.byte_offset);
      const count=(sizes.get(row.chapter_id)??0)+1;
      check(count<=8);
      sizes.set(row.chapter_id,count);
    }
  }
  let index = 0;
  for (const id of chapters) check(data.heads[index++] === (last.get(id) ?? null));
}
