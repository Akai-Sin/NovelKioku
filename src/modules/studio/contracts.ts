import { boundedChapterByteLength, isRevisionId, MAX_CHAPTER_BYTES } from "../../shared/revision-values.ts";

export const MAX_HISTORY_PAGE = 20;
export const MAX_DRAFT_VERSION = 2147483647;

export type StudioSelection = {
  readonly novelId: string;
  readonly volumeId: string;
  readonly chapterId: string;
};
export type StudioScope = StudioSelection & { readonly ownerId: string };
export type HistoryQuery = StudioSelection & {
  readonly pageSize: number;
  readonly before: number | null;
};
export type RevisionQuery = StudioSelection & { readonly revisionId: string };
export type RevisionSummary = {
  readonly revisionId: string;
  readonly parent: string | null;
  readonly sequence: number;
  readonly byteLength: number;
};
export type HistoryPage = StudioScope & (
  | { readonly state: "unavailable" }
  | { readonly state: "available"; readonly rows: readonly RevisionSummary[]; readonly nextBefore: number | null }
);
export type RevisionResult = StudioScope & (
  | { readonly state: "unavailable" }
  | { readonly state: "committed"; readonly revision: RevisionSummary; readonly text: string }
);
export type DraftSave = StudioSelection & {
  readonly draftId: string;
  readonly requestId: string;
  readonly baseRevision: string | null;
  readonly expectedVersion: number;
  readonly text: string;
};
export type DraftSnapshot = StudioScope & {
  readonly draftId: string;
  readonly baseRevision: string | null;
  readonly version: number;
  readonly text: string;
};
export type DraftDecision = "outdated" | "conflict" | "unchanged" | "limit" | "ready";

const selectionKeys = ["novelId", "volumeId", "chapterId"];
const scopeKeys = ["ownerId", ...selectionKeys];
const revisionKeys = ["revisionId", "parent", "sequence", "byteLength"];
function invalid(): never { throw new Error("INVALID_STUDIO_CONTRACT"); }

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return invalid();
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || !keys.every(key => own.includes(key))) return invalid();
  const result: Record<string, unknown> = {};
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor)) return invalid();
    result[key] = descriptor.value;
  }
  return result;
}

function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return invalid();
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (!descriptor?.enumerable || !("value" in descriptor)) return invalid();
  return descriptor.value;
}

function id(value: unknown): string { return isRevisionId(value) ? value : invalid(); }
function nullableId(value: unknown): string | null { return value === null ? null : id(value); }
function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || Object.is(value, -0) || value < min || value > max) return invalid();
  return value;
}
function sequence(value: unknown): number { return integer(value, 1, Number.MAX_SAFE_INTEGER); }
function body(value: unknown): { text: string; bytes: number } {
  if (typeof value !== "string") return invalid();
  const bytes = boundedChapterByteLength(value);
  if (bytes === null) return invalid();
  return { text: value, bytes };
}
function selection(r: Record<string, unknown>): StudioSelection {
  return { novelId: id(r.novelId), volumeId: id(r.volumeId), chapterId: id(r.chapterId) };
}
function sameSelection(a: StudioSelection, b: StudioSelection) {
  return a.novelId === b.novelId && a.volumeId === b.volumeId && a.chapterId === b.chapterId;
}
function scoped(r: Record<string, unknown>, expected: StudioScope): StudioScope {
  const actual = { ownerId: id(r.ownerId), ...selection(r) };
  if (actual.ownerId !== expected.ownerId || !sameSelection(actual, expected)) return invalid();
  return actual;
}
export function parseRevisionSummary(value: unknown): RevisionSummary {
  const r = record(value, revisionKeys);
  const result = { revisionId: id(r.revisionId), parent: nullableId(r.parent),
    sequence: sequence(r.sequence), byteLength: integer(r.byteLength, 0, MAX_CHAPTER_BYTES) };
  if (result.parent === result.revisionId || (result.sequence === 1) !== (result.parent === null)) return invalid();
  return result;
}

export function parseHistoryQuery(value: unknown): HistoryQuery {
  const r = record(value, [...selectionKeys, "pageSize", "before"]);
  return { ...selection(r), pageSize: integer(r.pageSize, 1, MAX_HISTORY_PAGE),
    before: r.before === null ? null : sequence(r.before) };
}
export function parseRevisionQuery(value: unknown): RevisionQuery {
  const r = record(value, [...selectionKeys, "revisionId"]);
  return { ...selection(r), revisionId: id(r.revisionId) };
}

/** Trusted-adapter projection only. A cursor is a bound, not an access grant. */
export function parseHistoryPage(value: unknown, query: HistoryQuery, expected: StudioScope): HistoryPage {
  const q = parseHistoryQuery(query);
  if (!sameSelection(q, expected)) return invalid();
  const state = field(value, "state");
  if (state === "unavailable") {
    return { ...scoped(record(value, [...scopeKeys, "state"]), expected), state };
  }
  if (state !== "available") return invalid();
  const r = record(value, [...scopeKeys, "state", "rows", "nextBefore"]);
  const scope = scoped(r, expected);
  if (!Array.isArray(r.rows) || r.rows.length > q.pageSize) return invalid();
  const rows: RevisionSummary[] = [];
  const seen = new Set<string>();
  let previous = q.before;
  for (let i = 0; i < r.rows.length; i++) {
    const row = parseRevisionSummary(field(r.rows, String(i)));
    if ((previous !== null && row.sequence !== previous - 1) || seen.has(row.revisionId)) return invalid();
    const newer = rows[rows.length - 1];
    if (newer && (newer.sequence !== row.sequence + 1 || newer.parent !== row.revisionId)) return invalid();
    seen.add(row.revisionId);
    previous = row.sequence;
    rows.push(row);
  }
  const nextBefore = r.nextBefore === null ? null : sequence(r.nextBefore);
  const last = rows[rows.length - 1];
  if (!last && q.before !== null && q.before > 1) return invalid();
  if (nextBefore !== null) {
    if (rows.length !== q.pageSize || !last || last.sequence !== nextBefore || last.sequence <= 1) return invalid();
  } else if (last && last.sequence !== 1) return invalid();
  return { ...scope, state, rows, nextBefore };
}

/** Adapter must verify the selected committed row and ciphertext before constructing this result. */
export function parseRevisionResult(value: unknown, query: RevisionQuery, expected: StudioScope): RevisionResult {
  const q = parseRevisionQuery(query);
  if (!sameSelection(q, expected)) return invalid();
  const state = field(value, "state");
  if (state === "unavailable") return { ...scoped(record(value, [...scopeKeys, "state"]), expected), state };
  if (state !== "committed") return invalid();
  const r = record(value, [...scopeKeys, "state", "revision", "text"]);
  const scope = scoped(r, expected);
  const summary = parseRevisionSummary(r.revision);
  const content = body(r.text);
  if (summary.revisionId !== q.revisionId || summary.byteLength !== content.bytes) return invalid();
  return { ...scope, state, revision: summary, text: content.text };
}

export function parseDraftRead(value:unknown) {
  const r=record(value,[...selectionKeys,"draftId","requestId"]);
  return {...selection(r),draftId:id(r.draftId),requestId:nullableId(r.requestId)};
}
export function parseDraftSave(value: unknown): DraftSave {
  const r = record(value, [...selectionKeys, "draftId", "requestId", "baseRevision", "expectedVersion", "text"]);
  return { ...selection(r), draftId: id(r.draftId), requestId: id(r.requestId),
    baseRevision: nullableId(r.baseRevision), expectedVersion: integer(r.expectedVersion, 0, MAX_DRAFT_VERSION),
    text: body(r.text).text };
}
export function parseDraftSnapshot(value: unknown, expected: StudioScope, draftId: string): DraftSnapshot {
  const r = record(value, [...scopeKeys, "draftId", "baseRevision", "version", "text"]);
  const scope = scoped(r, expected);
  if (id(r.draftId) !== id(draftId)) return invalid();
  return { ...scope, draftId, baseRevision: nullableId(r.baseRevision),
    version: integer(r.version, 1, MAX_DRAFT_VERSION), text: body(r.text).text };
}

/** Pure preflight, not a transaction, authorization check or durable receipt.
 * Caller supplies the verified head and authenticated draft, then must recheck in SQL.
 * A conflict never authorizes replacing or discarding either draft.
 */
export function decideDraftSave(input: unknown, current: unknown, head: unknown, expected: StudioScope): DraftDecision {
  const intent = parseDraftSave(input);
  if (!sameSelection(intent, expected) || !isRevisionId(expected.ownerId)) return invalid();
  const base = nullableId(head);
  const saved = current === null ? null : parseDraftSnapshot(current, expected, intent.draftId);
  if (intent.baseRevision !== base) return "outdated";
  if ((saved?.version ?? 0) !== intent.expectedVersion) return "conflict";
  if (saved && saved.baseRevision !== intent.baseRevision) return "outdated";
  if (saved && saved.text === intent.text) return "unchanged";
  if (saved?.version === MAX_DRAFT_VERSION) return "limit";
  return "ready";
}
