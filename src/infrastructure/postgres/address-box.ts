import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { recoveryEmail } from "../../lib/recovery.ts";

type Mac = (scope: string, value: string) => string;

// Separate keys per purpose and binding. The ciphertext is never an authentication identifier.
export function sealAddress(mac: Mac, binding: string, email: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    Buffer.from(mac("address-display", binding), "hex"),
    iv,
  );
  return Buffer.concat([
    iv,
    cipher.update(email, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64url");
}
export function readAddress(mac: Mac, binding: string, box: unknown) {
  if (typeof box !== "string" || !/^[A-Za-z0-9_-]{40,380}$/.test(box)) return;
  try {
    const bytes = Buffer.from(box, "base64url");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(mac("address-display", binding), "hex"),
      bytes.subarray(0, 12),
    );
    decipher.setAuthTag(bytes.subarray(-16));
    return recoveryEmail(
      Buffer.concat([
        decipher.update(bytes.subarray(12, -16)),
        decipher.final(),
      ]).toString("utf8"),
    );
  } catch {
    return;
  }
}
