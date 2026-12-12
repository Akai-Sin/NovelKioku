import { isUuid, isMetadataText, isSourceRef, isPosition } from "../../shared/catalog-values.ts";
export { isUuid, MAX_SOURCE_REF_BYTES } from "../../shared/catalog-values.ts";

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

const fields = ["ownerId", "novelId", "volumeId", "chapterId", "position", "title", "sourceRef"];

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
      !isPosition(position) || !isMetadataText(title, 512) || !isSourceRef(sourceRef)) {
    throw new Error("INVALID_CATALOG_METADATA");
  }
  return { ownerId, novelId, volumeId, chapterId, position, title, sourceRef };
}
