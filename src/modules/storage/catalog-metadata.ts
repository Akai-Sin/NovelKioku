/** Draft provider-neutral chapter metadata contract. No provider calls or chapter text. */
export interface ChapterCatalogMetadata {
  readonly ownerId: string;
  readonly novelId: string;
  readonly volumeId: string;
  readonly chapterId: string;
  readonly position: number;
  readonly title: string;
  readonly sourceRef: string | null;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MAX_SOURCE_REF_BYTES = 2048;
const fields = ["ownerId", "novelId", "volumeId", "chapterId", "position", "title", "sourceRef"];

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && uuidPattern.test(value);
}

function isMetadataText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit * 2 &&
    value.isWellFormed() && !value.includes("\u0000") && value.trim().length > 0 &&
    [...value].length <= limit;
}

/** Decode a metadata projection from a trusted adapter, then check expected owner scope.
 * The expected owner must come from verified server identity. This is not authorization.
 * A sourceRef is opaque provenance, never an instruction to fetch source content.
 */
export function parseChapterCatalogMetadata(value: unknown, expectedOwnerId: string): ChapterCatalogMetadata {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || !fields.every((key) => Object.hasOwn(value, key)) ||
      !("ownerId" in value && "novelId" in value && "volumeId" in value && "chapterId" in value &&
        "position" in value && "title" in value && "sourceRef" in value)) {
    throw new Error("INVALID_CATALOG_METADATA");
  }
  const { ownerId, novelId, volumeId, chapterId, position, title, sourceRef } = value;
  if (!isUuid(ownerId) || ownerId !== expectedOwnerId ||
      !isUuid(novelId) || !isUuid(volumeId) || !isUuid(chapterId) ||
      typeof position !== "number" || !Number.isInteger(position) || position < 1 || position > 2147483647 ||
      !isMetadataText(title, 512) || (sourceRef !== null &&
        (!isMetadataText(sourceRef, MAX_SOURCE_REF_BYTES) ||
          Buffer.byteLength(sourceRef, "utf8") > MAX_SOURCE_REF_BYTES))) {
    throw new Error("INVALID_CATALOG_METADATA");
  }
  return { ownerId, novelId, volumeId, chapterId, position, title, sourceRef };
}
