import { supportedSearchText } from "./repertoire.ts";
import { isMetadataText, isUuid } from "../../shared/catalog-values.ts";

export const MAX_SEARCH_SCALARS = 128;
export const MAX_SEARCH_BYTES = 512;
export const MAX_SEARCH_PAGE = 20;
export const MAX_SEARCH_RESPONSE_BYTES = 128 * 1024;

export type SearchKind = "novel" | "volume" | "chapter";
export type SearchRank = 0 | 1 | 2 | 3 | 4 | 5;
type SearchFilter = {
  readonly kind: SearchKind;
  readonly query: string;
  readonly scopeNovelId: string | null;
  readonly scopeVolumeId: string | null;
};
type Identity = {
  readonly novelId: string;
  readonly volumeId: string | null;
  readonly chapterId: string | null;
};
type RankedIdentity = Identity & { readonly rank: SearchRank };
export type SearchCursor = SearchFilter & RankedIdentity;
export type SearchQuery = SearchFilter & {
  readonly pageSize: number;
  readonly cursor: SearchCursor | null;
};
export type SearchHit = RankedIdentity & {
  readonly ownerId: string;
  readonly title: string;
};
export type SearchPage =
  | { readonly state: "unavailable" }
  | { readonly state: "available"; readonly rows: readonly SearchHit[]; readonly next: SearchCursor | null };

const filterKeys = ["kind", "query", "scopeNovelId", "scopeVolumeId"];
const identityKeys = ["novelId", "volumeId", "chapterId"];
const cursorKeys = [...filterKeys, ...identityKeys, "rank"];

function invalid(): never { throw new Error("INVALID_SEARCH_CONTRACT"); }

// Decoded data records only, not an authorization or hostile Proxy sandbox.
function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return invalid();
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || !keys.every(key => own.includes(key))) return invalid();
  const result: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc?.enumerable || !("value" in desc)) return invalid();
    result[key] = desc.value;
  }
  return result;
}

function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return invalid();
  const desc = Object.getOwnPropertyDescriptor(value, key);
  if (!desc?.enumerable || !("value" in desc)) return invalid();
  return desc.value;
}

function id(value: unknown): string { return isUuid(value) ? value : invalid(); }
function nullableId(value: unknown): string | null { return value === null ? null : id(value); }
function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) ||
      Object.is(value, -0) || value < min || value > max) return invalid();
  return value;
}

function preserving(value: string): string {
  return value.normalize("NFC").toLowerCase().normalize("NFC");
}

function folded(value: string): string {
  return preserving(value).normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").normalize("NFC");
}

export function parseSearchTerm(value: unknown): string {
  if (!isMetadataText(value, MAX_SEARCH_SCALARS) ||
      new TextEncoder().encode(value).length > MAX_SEARCH_BYTES) return invalid();
  for (const scalar of value) {
    const point = scalar.codePointAt(0);
    if (point === undefined || point < 32 || (point >= 127 && point <= 159)) return invalid();
  }
  if (!supportedSearchText(value) || folded(value).trim().length === 0) return invalid();
  return value;
}

function matchRank(title: string, query: string): SearchRank | null {
  const t = preserving(title), q = preserving(query);
  if (t === q) return 0;
  if (t.startsWith(q)) return 1;
  if (t.includes(q)) return 2;
  const f = folded(title), needle = folded(query);
  if (f === needle) return 3;
  if (f.startsWith(needle)) return 4;
  if (f.includes(needle)) return 5;
  return null;
}

/** Literal title matching reference. Neither collation nor a SQL index guarantee. */
export function vietnameseTitleRank(title: unknown, query: unknown): SearchRank | null {
  if (!isMetadataText(title, 512) || !supportedSearchText(title)) return invalid();
  return matchRank(title, parseSearchTerm(query));
}

function filter(r: Record<string, unknown>): SearchFilter {
  const kind = r.kind;
  if (kind !== "novel" && kind !== "volume" && kind !== "chapter") return invalid();
  const scopeNovelId = nullableId(r.scopeNovelId);
  const scopeVolumeId = nullableId(r.scopeVolumeId);
  if (kind === "novel" && (scopeNovelId !== null || scopeVolumeId !== null)) return invalid();
  if (scopeVolumeId !== null && (kind !== "chapter" || scopeNovelId === null)) return invalid();
  return { kind, query: parseSearchTerm(r.query), scopeNovelId, scopeVolumeId };
}

function identity(r: Record<string, unknown>, q: SearchFilter): Identity {
  const novelId = id(r.novelId);
  const volumeId = nullableId(r.volumeId);
  const chapterId = nullableId(r.chapterId);
  if ((q.kind === "novel") !== (volumeId === null) ||
      (q.kind === "chapter") !== (chapterId !== null)) return invalid();
  if ((q.scopeNovelId !== null && novelId !== q.scopeNovelId) ||
      (q.scopeVolumeId !== null && volumeId !== q.scopeVolumeId)) return invalid();
  return { novelId, volumeId, chapterId };
}

function rank(value: unknown): SearchRank {
  return integer(value, 0, 5) as SearchRank;
}

function sameFilter(a: SearchFilter, b: SearchFilter): boolean {
  return a.kind === b.kind && a.query === b.query &&
    a.scopeNovelId === b.scopeNovelId && a.scopeVolumeId === b.scopeVolumeId;
}

function cursor(value: unknown, q: SearchFilter): SearchCursor {
  const r = record(value, cursorKeys);
  const f = filter(r);
  if (!sameFilter(f, q)) return invalid();
  return { ...f, ...identity(r, q), rank: rank(r.rank) };
}

export function parseSearchQuery(value: unknown): SearchQuery {
  const r = record(value, [...filterKeys, "pageSize", "cursor"]);
  const f = filter(r);
  return { ...f, pageSize: integer(r.pageSize, 1, MAX_SEARCH_PAGE),
    cursor: r.cursor === null ? null : cursor(r.cursor, f) };
}

function key(row: Identity): string {
  return row.novelId + "/" + (row.volumeId ?? "") + "/" + (row.chapterId ?? "");
}

function compare(a: RankedIdentity, b: RankedIdentity): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const first = key(a), second = key(b);
  return first === second ? 0 : first < second ? -1 : 1;
}

/** Trusted-adapter response validation only. Authenticate and check ancestry in SQL.
 * Adapter must bound raw frame size before decoding. No snapshot/issuance guarantee.
 */
export function parseSearchPage(value: unknown, query: unknown, owner: unknown): SearchPage {
  const q = parseSearchQuery(query);
  const ownerId = id(owner);
  const state = field(value, "state");
  if (state === "unavailable") {
    record(value, ["state"]);
    return { state };
  }
  if (state !== "available") return invalid();
  const r = record(value, ["state", "rows", "next"]);
  if (!Array.isArray(r.rows) || Object.getPrototypeOf(r.rows) !== Array.prototype ||
      r.rows.length > q.pageSize || Reflect.ownKeys(r.rows).length !== r.rows.length + 1) return invalid();
  const rows: SearchHit[] = [];
  const seen = new Set<string>();
  let previous: RankedIdentity | null = q.cursor;
  for (let i = 0; i < r.rows.length; i++) {
    const item = record(field(r.rows, String(i)), [...identityKeys, "ownerId", "title", "rank"]);
    if (item.ownerId !== ownerId || !isMetadataText(item.title, 512) || !supportedSearchText(item.title)) return invalid();
    const hit: SearchHit = { ...identity(item, q), ownerId, title: item.title, rank: rank(item.rank) };
    if (hit.rank !== matchRank(hit.title, q.query) ||
        seen.has(key(hit)) || (previous !== null && compare(previous, hit) >= 0)) return invalid();
    seen.add(key(hit));
    rows.push(hit);
    previous = hit;
  }
  const next = r.next === null ? null : cursor(r.next, q);
  if (next !== null && (rows.length !== q.pageSize || previous === null || compare(previous, next) !== 0)) return invalid();
  const result: SearchPage = { state, rows, next };
  if (new TextEncoder().encode(JSON.stringify(result)).length > MAX_SEARCH_RESPONSE_BYTES) return invalid();
  return result;
}
