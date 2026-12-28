export function recoveryEmail(value: unknown) {
  if (typeof value !== "string" || value.length > 254 || /[\r\n]/.test(value))
    return;
  const [local, domain, ...extra] = value.trim().split("@");
  if (
    !local ||
    local.length > 64 ||
    !domain ||
    extra.length ||
    !domain.includes(".") ||
    domain.toLowerCase().endsWith(".invalid")
  )
    return;
  if (
    !local.split(".").every((part) => /^[a-zA-Z0-9_+-]+$/.test(part)) ||
    !domain
      .split(".")
      .every((part) =>
        /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(part),
      )
  )
    return;
  return local + "@" + domain.toLowerCase();
}
export function resetToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}
