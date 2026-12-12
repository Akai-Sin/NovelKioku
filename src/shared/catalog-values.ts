/** Pure metadata validators shared by the existing storage projection and catalog. */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MAX_SOURCE_REF_BYTES = 2048;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && uuidPattern.test(value);
}
export function isMetadataText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit * 2 &&
    value.isWellFormed() && !value.includes("\u0000") && value.trim().length > 0 &&
    [...value].length <= limit;
}
export function isSourceRef(value: unknown): value is string | null {
  return value === null || (isMetadataText(value, MAX_SOURCE_REF_BYTES) &&
    Buffer.byteLength(value, "utf8") <= MAX_SOURCE_REF_BYTES);
}
export function isPosition(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2147483647;
}
