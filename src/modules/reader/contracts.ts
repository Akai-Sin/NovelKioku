import { MAX_CHAPTER_BYTES, isRevisionId } from "../../shared/revision-values.ts";

export interface ChapterSelection {
  readonly novelId: string;
  readonly volumeId: string;
  readonly chapterId: string;
}
export interface ReaderScope extends ChapterSelection {
  readonly ownerId: string;
}
type AvailableChapter = ReaderScope & {
  readonly state: "published";
  readonly revisionId: string;
  readonly byteLength: number;
  readonly text: string;
};
export type ReaderResult = AvailableChapter | (ReaderScope & {
  readonly state: "unavailable" | "unpublished";
});
export type ReaderLocator = ReaderScope & {
  readonly revisionId: string;
  readonly locatorVersion: 1;
  readonly byteOffset: number;
};
export type ResolvedLocator =
  | { readonly state: "current"; readonly byteOffset: number; readonly utf16Index: number }
  | { readonly state: "outdated" };

const selectionFields = ["novelId", "volumeId", "chapterId"];
const scopeFields = ["ownerId", ...selectionFields];
function invalid(): never { throw new Error("INVALID_READER_CONTRACT"); }

// Only decoded data records; no inherited fields, accessors, symbols or extras.
function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return invalid();
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return invalid();
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length || !keys.every(key => actual.includes(key))) return invalid();
  const data: Record<string, unknown> = {};
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc?.enumerable || !("value" in desc)) return invalid();
    data[key] = desc.value;
  }
  return data;
}

function selection(data: Record<string, unknown>): ChapterSelection {
  const { novelId, volumeId, chapterId } = data;
  if (!isRevisionId(novelId) || !isRevisionId(volumeId) || !isRevisionId(chapterId)) return invalid();
  return { novelId, volumeId, chapterId };
}

export function parseChapterSelection(value: unknown): ChapterSelection {
  return selection(record(value, selectionFields));
}

function scoped(data: Record<string, unknown>, expected: ReaderScope): ReaderScope {
  const ids = selection(data);
  const ownerId = data.ownerId;
  if (!isRevisionId(ownerId) || ownerId !== expected.ownerId ||
      ids.novelId !== expected.novelId || ids.volumeId !== expected.volumeId ||
      ids.chapterId !== expected.chapterId) return invalid();
  return { ownerId, ...ids };
}

function scalarBytes(scalar: string): number {
  const point = scalar.codePointAt(0);
  if (point === undefined) return invalid();
  return point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
}

/** Validate scalar text without normalization or allocating a second UTF-8 copy. */
export function chapterByteLength(text: unknown): number {
  if (typeof text !== "string" || text.length > MAX_CHAPTER_BYTES || !text.isWellFormed()) return invalid();
  let bytes = 0;
  for (const scalar of text) {
    bytes += scalarBytes(scalar);
    if (bytes > MAX_CHAPTER_BYTES) return invalid();
  }
  return bytes;
}

/** Internal trusted-adapter response shape, NOT an authorization or browser projection.
 * Published revision and text must originate from the same verified committed row.
 */
export function parseReaderResult(value: unknown, expected: ReaderScope): ReaderResult {
  if (value === null || typeof value !== "object") return invalid();
  const state = Object.getOwnPropertyDescriptor(value, "state");
  if (!state?.enumerable || !("value" in state)) return invalid();
  if (state.value === "unavailable" || state.value === "unpublished") {
    const r = record(value, [...scopeFields, "state"]);
    return { ...scoped(r, expected), state: state.value };
  }
  if (state.value !== "published") return invalid();
  const r = record(value, [...scopeFields, "state", "revisionId", "byteLength", "text"]);
  const scope = scoped(r, expected);
  if (!isRevisionId(r.revisionId) || typeof r.text !== "string" ||
      typeof r.byteLength !== "number" || r.byteLength !== chapterByteLength(r.text)) return invalid();
  return { ...scope, state: "published", revisionId: r.revisionId, byteLength: r.byteLength, text: r.text };
}

function boundedOffset(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 ||
      value > MAX_CHAPTER_BYTES || Object.is(value, -0)) return invalid();
  return value;
}

/** Exact scalar boundaries only, not grapheme positions or visual scroll coordinates. */
function convertOffset(text: string, target: number, unit: "byte" | "utf16"): number {
  chapterByteLength(text);
  boundedOffset(target);
  let bytes = 0, utf16 = 0;
  for (const scalar of text) {
    if ((unit === "byte" ? bytes : utf16) === target) return unit === "byte" ? utf16 : bytes;
    bytes += scalarBytes(scalar);
    utf16 += scalar.length;
    if ((unit === "byte" ? bytes : utf16) > target) return invalid();
  }
  if ((unit === "byte" ? bytes : utf16) !== target) return invalid();
  return unit === "byte" ? utf16 : bytes;
}
export const byteOffsetToUtf16 = (text: string, offset: number): number => convertOffset(text, offset, "byte");
export const utf16ToByteOffset = (text: string, index: number): number => convertOffset(text, index, "utf16");

export function parseReaderLocator(value: unknown, expected: ReaderScope): ReaderLocator {
  const r = record(value, [...scopeFields, "revisionId", "locatorVersion", "byteOffset"]);
  const scope = scoped(r, expected);
  if (!isRevisionId(r.revisionId) || r.locatorVersion !== 1) return invalid();
  return { ...scope, revisionId: r.revisionId, locatorVersion: 1, byteOffset: boundedOffset(r.byteOffset) };
}

/** Never reuse an old offset for another revision, even when text appears equal. */
export function resolveReaderLocator(value: unknown, current: unknown, expected: ReaderScope): ResolvedLocator {
  const locator = parseReaderLocator(value, expected);
  const chapter = parseReaderResult(current, expected);
  if (chapter.state !== "published" || locator.revisionId !== chapter.revisionId) return { state: "outdated" };
  return { state: "current", byteOffset: locator.byteOffset,
    utf16Index: byteOffsetToUtf16(chapter.text, locator.byteOffset) };
}
