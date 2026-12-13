/** Shared publication and reader value limits; no storage or provider dependencies. */
export const MAX_CHAPTER_BYTES = 2 * 1024 * 1024;
const revisionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isRevisionId(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && revisionIdPattern.test(value);
}
