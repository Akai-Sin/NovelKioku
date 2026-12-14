export function username(input: string) {
  const name = input.trim().toLowerCase();
  return /^[a-z0-9_]{3,32}$/.test(name) ? name : undefined;
}
export function passwordAllowed(input: string) {
  const size = Array.from(input).length;
  return (
    size >= 14 &&
    size <= 128 &&
    input.trim().length > 0 &&
    !/[\u0000-\u001f\u007f\ud800-\udfff]/u.test(input)
  );
}
