import type { PublishRequest, RevisionRef } from "./contracts";

/** Prototype limits and canonical reference shape shared by publication and recovery. */
export const MAX_CHAPTER_BYTES = 2 * 1024 * 1024;
const revisionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digestPattern = /^[0-9a-f]{64}$/;

export function isRevisionId(value: unknown): value is string {
  return typeof value === "string" && revisionIdPattern.test(value);
}

export function isRevisionRef(value: unknown): value is RevisionRef {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const fields = ["id", "objectKey", "byteLength", "sha256", "format"];
  if (Object.keys(value).length !== fields.length || !fields.every((key) => Object.hasOwn(value, key))) return false;
  if (!("id" in value && "objectKey" in value && "byteLength" in value && "sha256" in value && "format" in value)) return false;
  return isRevisionId(value.id) &&
    value.objectKey === "revisions/" + value.id &&
    typeof value.byteLength === "number" && Number.isSafeInteger(value.byteLength) &&
    value.byteLength >= 0 && value.byteLength <= MAX_CHAPTER_BYTES &&
    typeof value.sha256 === "string" && digestPattern.test(value.sha256) &&
    value.format === "text/plain; charset=utf-8";
}

/**
 * Validate returned reservation/finalization metadata before using it.
 * Reservation retries may use a different UUID from the newly proposed one.
 * Finalization must refer to the exact reservation that was uploaded.
 */
export function validatePublishResult(value: unknown, requested: PublishRequest, requireSameRevision: boolean): PublishRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      !("requestId" in value && "expected" in value && "revision" in value && "state" in value) ||
      value.requestId !== requested.requestId || value.expected !== requested.expected ||
      !isRevisionRef(value.revision) ||
      value.revision.byteLength !== requested.revision.byteLength ||
      value.revision.sha256 !== requested.revision.sha256 ||
      value.revision.format !== requested.revision.format ||
      (requireSameRevision && value.revision.id !== requested.revision.id) ||
      (value.state !== "pending" && value.state !== "committed" && value.state !== "conflict")) {
    throw new Error("INVALID_STORAGE_METADATA");
  }
  return {
    requestId: requested.requestId,
    expected: requested.expected,
    revision: value.revision,
    state: value.state,
  };
}
