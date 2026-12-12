import { isUuid } from "./catalog-metadata.ts";
import { MAX_CHAPTER_BYTES } from "./revision-validation.ts";

/** Metadata-only revision-bound locator, not an authorization or sync API. */
export interface ReadingLocation {
  readonly ownerId: string;
  readonly chapterId: string;
  readonly revisionId: string;
  readonly locatorVersion: 1;
  readonly byteOffset: number;
}

const fields = ["ownerId", "chapterId", "revisionId", "locatorVersion", "byteOffset"];

export function parseReadingLocation(
  value: unknown,
  expected: Pick<ReadingLocation, "ownerId" | "chapterId" | "revisionId">,
): ReadingLocation {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      Object.keys(value).length !== fields.length ||
      !fields.every((key) => Object.hasOwn(value, key)) ||
      !("ownerId" in value && "chapterId" in value && "revisionId" in value &&
        "locatorVersion" in value && "byteOffset" in value)) {
    throw new Error("INVALID_READING_LOCATION");
  }
  const { ownerId, chapterId, revisionId, locatorVersion, byteOffset } = value;
  if (!isUuid(ownerId) || ownerId !== expected.ownerId ||
      !isUuid(chapterId) || chapterId !== expected.chapterId ||
      !isUuid(revisionId) || revisionId !== expected.revisionId ||
      locatorVersion !== 1 || typeof byteOffset !== "number" ||
      !Number.isInteger(byteOffset) || byteOffset < 0 || byteOffset > MAX_CHAPTER_BYTES) {
    throw new Error("INVALID_READING_LOCATION");
  }
  return { ownerId, chapterId, revisionId, locatorVersion, byteOffset };
}

/** Only for already integrity-verified valid UTF-8 bytes of the referenced revision.
 * Scalar boundary, not grapheme/paragraph boundary. Never use across revisions.
 */
export function isReadingByteBoundary(bytes: Uint8Array, byteOffset: number): boolean {
  if (bytes.byteLength > MAX_CHAPTER_BYTES || !Number.isInteger(byteOffset) ||
      byteOffset < 0 || byteOffset > bytes.byteLength) return false;
  if (byteOffset === bytes.byteLength) return true;
  const byte = bytes[byteOffset];
  return byte !== undefined && (byte & 0xc0) !== 0x80;
}
