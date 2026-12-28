export function factorCode(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{8}){3})$/i.test(value)
  )
    return;
  return value.toLowerCase().replaceAll("-", "");
}
export function validBatch(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length === 8 &&
    value.every((code) => !!factorCode(code)) &&
    new Set(value.map(factorCode)).size === 8
  );
}
