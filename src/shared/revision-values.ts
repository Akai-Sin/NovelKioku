/** Shared publication and reader value limits; no storage or provider dependencies. */
export const MAX_CHAPTER_BYTES = 2 * 1024 * 1024;
const revisionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isRevisionId(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && revisionIdPattern.test(value);
}

/** Exact UTF-8 byte count of well-formed chapter text, or null if invalid/over budget.
 * Does not normalize, classify language or allocate an encoded copy.
 */
export function boundedChapterByteLength(text: unknown): number | null {
  if (typeof text !== "string" || text.length > MAX_CHAPTER_BYTES || !text.isWellFormed()) return null;
  let bytes = 0;
  for (const scalar of text) {
    const point = scalar.codePointAt(0);
    if (point === undefined) return null;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (bytes > MAX_CHAPTER_BYTES) return null;
  }
  return bytes;
}
