import { isUuid, isMetadataText, isSourceRef, isPosition } from "../../shared/catalog-values.ts";

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_CATALOG_RESPONSE_BYTES = 512 * 1024;

type NovelCursor = { readonly operation: "listNovels"; readonly after: string };
type VolumeCursor = { readonly operation: "listVolumes"; readonly novelId: string; readonly after: number };
type ChapterCursor = { readonly operation: "listChapters"; readonly novelId: string; readonly volumeId: string; readonly after: number };
export type CatalogCursor = NovelCursor | VolumeCursor | ChapterCursor;
export type CatalogListQuery =
  | { readonly operation: "listNovels"; readonly pageSize: number; readonly cursor: NovelCursor | null }
  | { readonly operation: "listVolumes"; readonly novelId: string; readonly pageSize: number; readonly cursor: VolumeCursor | null }
  | { readonly operation: "listChapters"; readonly novelId: string; readonly volumeId: string; readonly pageSize: number; readonly cursor: ChapterCursor | null };
export type CatalogQuery = CatalogListQuery | { readonly operation: "getNovel"; readonly novelId: string };

export interface NovelMetadata {
  readonly ownerId: string;
  readonly novelId: string;
  readonly title: string;
  readonly sourceRef: string | null;
}
export interface VolumeMetadata {
  readonly ownerId: string;
  readonly novelId: string;
  readonly volumeId: string;
  readonly position: number;
  readonly title: string;
}
export interface ChapterMetadata extends NovelMetadata {
  readonly volumeId: string;
  readonly chapterId: string;
  readonly position: number;
}
export type CatalogRow = NovelMetadata | VolumeMetadata | ChapterMetadata;
export interface CatalogPage {
  readonly rows: readonly CatalogRow[];
  readonly next: CatalogCursor | null;
}

function invalidRequest(): never { throw new Error("INVALID_CATALOG_REQUEST"); }
function invalidMetadata(): never { throw new Error("INVALID_CATALOG_METADATA"); }

// Data-only decoded records. Reject inherited fields, accessors, symbols and unknown keys.
export function record(value: unknown, required: readonly string[], optional: readonly string[], fail: () => never): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail();
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return fail();
  const keys = Reflect.ownKeys(value);
  if (keys.length < required.length || keys.length > required.length + optional.length) return fail();
  const result: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of keys) {
    if (typeof key !== "string" || (!required.includes(key) && !optional.includes(key))) return fail();
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor)) return fail();
    result[key] = descriptor.value;
  }
  if (!required.every(key => Object.hasOwn(result, key))) return fail();
  return result;
}
function operation(value: unknown): unknown {
  if (!value || typeof value !== "object") return invalidRequest();
  const desc = Object.getOwnPropertyDescriptor(value, "operation");
  if (!desc?.enumerable || !("value" in desc)) return invalidRequest();
  return desc.value;
}
function size(value: Record<string, unknown>): number {
  const n = Object.hasOwn(value, "pageSize") ? value.pageSize : DEFAULT_PAGE_SIZE;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_PAGE_SIZE) return invalidRequest();
  return n;
}

/** An untrusted cursor only specifies navigation, never identity or permission. */
export function parseCatalogQuery(value: unknown): CatalogQuery {
  switch (operation(value)) {
    case "getNovel": {
      const q = record(value, ["operation", "novelId"], [], invalidRequest);
      if (!isUuid(q.novelId)) return invalidRequest();
      return { operation: "getNovel", novelId: q.novelId };
    }
    case "listNovels": {
      const q = record(value, ["operation"], ["pageSize", "cursor"], invalidRequest);
      const pageSize = size(q);
      if (!Object.hasOwn(q, "cursor") || q.cursor === null) return { operation: "listNovels", pageSize, cursor: null };
      const c = record(q.cursor, ["operation", "after"], [], invalidRequest);
      if (c.operation !== "listNovels" || !isUuid(c.after)) return invalidRequest();
      return { operation: "listNovels", pageSize, cursor: { operation: "listNovels", after: c.after } };
    }
    case "listVolumes": {
      const q = record(value, ["operation", "novelId"], ["pageSize", "cursor"], invalidRequest);
      const pageSize = size(q);
      if (!isUuid(q.novelId)) return invalidRequest();
      if (!Object.hasOwn(q, "cursor") || q.cursor === null) return { operation: "listVolumes", novelId: q.novelId, pageSize, cursor: null };
      const c = record(q.cursor, ["operation", "novelId", "after"], [], invalidRequest);
      if (c.operation !== "listVolumes" || c.novelId !== q.novelId || !isPosition(c.after)) return invalidRequest();
      return { operation: "listVolumes", novelId: q.novelId, pageSize, cursor: { operation: "listVolumes", novelId: q.novelId, after: c.after } };
    }
    case "listChapters": {
      const q = record(value, ["operation", "novelId", "volumeId"], ["pageSize", "cursor"], invalidRequest);
      const pageSize = size(q);
      if (!isUuid(q.novelId) || !isUuid(q.volumeId)) return invalidRequest();
      if (!Object.hasOwn(q, "cursor") || q.cursor === null) return { operation: "listChapters", novelId: q.novelId, volumeId: q.volumeId, pageSize, cursor: null };
      const c = record(q.cursor, ["operation", "novelId", "volumeId", "after"], [], invalidRequest);
      if (c.operation !== "listChapters" || c.novelId !== q.novelId || c.volumeId !== q.volumeId || !isPosition(c.after)) return invalidRequest();
      return { operation: "listChapters", novelId: q.novelId, volumeId: q.volumeId, pageSize,
        cursor: { operation: "listChapters", novelId: q.novelId, volumeId: q.volumeId, after: c.after } };
    }
    default: return invalidRequest();
  }
}
const common = ["ownerId", "novelId", "title"];
function commonRow(row: Record<string, unknown>, expectedOwner: string) {
  if (!isUuid(expectedOwner) || row.ownerId !== expectedOwner || !isUuid(row.novelId) || !isMetadataText(row.title, 512)) return invalidMetadata();
  return { ownerId: expectedOwner, novelId: row.novelId, title: row.title };
}
function novel(value: unknown, owner: string): NovelMetadata {
  const r = record(value, [...common, "sourceRef"], [], invalidMetadata);
  const fields = commonRow(r, owner);
  if (!isSourceRef(r.sourceRef)) return invalidMetadata();
  return { ...fields, sourceRef: r.sourceRef };
}
function volume(value: unknown, owner: string, novelId: string): VolumeMetadata {
  const r = record(value, [...common, "volumeId", "position"], [], invalidMetadata);
  const fields = commonRow(r, owner);
  if (fields.novelId !== novelId || !isUuid(r.volumeId) || !isPosition(r.position)) return invalidMetadata();
  return { ...fields, volumeId: r.volumeId, position: r.position };
}
function chapter(value: unknown, owner: string, novelId: string, volumeId: string): ChapterMetadata {
  const r = record(value, [...common, "volumeId", "chapterId", "position", "sourceRef"], [], invalidMetadata);
  const fields = commonRow(r, owner);
  if (fields.novelId !== novelId || r.volumeId !== volumeId || !isUuid(volumeId) ||
      !isUuid(r.chapterId) || !isPosition(r.position) || !isSourceRef(r.sourceRef)) return invalidMetadata();
  return { ...fields, volumeId, chapterId: r.chapterId, position: r.position, sourceRef: r.sourceRef };
}
function budget(value: unknown) {
  // The future adapter must also bound transport before parsing; this only bounds validated JSON.
  if (Buffer.byteLength(JSON.stringify(value), "utf8") > MAX_CATALOG_RESPONSE_BYTES) return invalidMetadata();
}
export function parseNovelResult(value: unknown, query: unknown, expectedOwner: string): NovelMetadata | null {
  const q = parseCatalogQuery(query);
  if (q.operation !== "getNovel") return invalidRequest();
  if (!isUuid(expectedOwner)) return invalidMetadata();
  if (value === null) return null; // adapter must enforce missing/foreign parity
  const row = novel(value, expectedOwner);
  if (row.novelId !== q.novelId) return invalidMetadata();
  budget(row);
  return row;
}

/** Accept at most one lookahead row from an admitted, scoped adapter; validate it too.
 * This is not authentication, a SQL query, or proof that a parent exists.
 */
export function parseCatalogPage(value: unknown, query: unknown, expectedOwner: string): CatalogPage {
  const q = parseCatalogQuery(query);
  if (q.operation === "getNovel") return invalidRequest();
  if (!isUuid(expectedOwner) || !Array.isArray(value) || value.length > q.pageSize + 1 ||
      Reflect.ownKeys(value).length !== value.length + 1) return invalidMetadata();
  const rows: CatalogRow[] = [];
  const ids = new Set<string>();
  let previous: CatalogCursor | null = q.cursor;
  let lastReturned: CatalogCursor | null = null;
  for (let i = 0; i < value.length; i++) {
    const desc = Object.getOwnPropertyDescriptor(value, String(i));
    if (!desc?.enumerable || !("value" in desc)) return invalidMetadata();
    const raw: unknown = desc.value;
    let row: CatalogRow;
    let cursor: CatalogCursor;
    let id: string;
    switch (q.operation) {
      case "listNovels": {
        const item = novel(raw, expectedOwner);
        if (previous?.operation === "listNovels" && item.novelId <= previous.after) return invalidMetadata();
        row = item; id = item.novelId; cursor = { operation: "listNovels", after: item.novelId };
        break;
      }
      case "listVolumes": {
        const item = volume(raw, expectedOwner, q.novelId);
        if (previous?.operation === "listVolumes" && item.position <= previous.after) return invalidMetadata();
        row = item; id = item.volumeId;
        cursor = { operation: "listVolumes", novelId: q.novelId, after: item.position };
        break;
      }
      case "listChapters": {
        const item = chapter(raw, expectedOwner, q.novelId, q.volumeId);
        if (previous?.operation === "listChapters" && item.position <= previous.after) return invalidMetadata();
        row = item; id = item.chapterId;
        cursor = { operation: "listChapters", novelId: q.novelId, volumeId: q.volumeId, after: item.position };
        break;
      }
    }
    if (ids.has(id)) return invalidMetadata();
    ids.add(id);
    rows.push(row);
    previous = cursor;
    if (i < q.pageSize) lastReturned = cursor;
  }
  budget(rows);
  const page = { rows: rows.slice(0, q.pageSize), next: rows.length > q.pageSize ? lastReturned : null };
  budget(page);
  return page;
}
