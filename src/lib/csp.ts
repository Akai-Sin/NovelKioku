import { randomBytes } from "node:crypto";

export function documentPolicy() {
  const nonce = randomBytes(24).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'",
    "form-action 'self'", "img-src 'self' data:", "font-src 'self'",
    "connect-src 'self'" + (dev ? " ws: wss:" : ""),
    `script-src 'nonce-${nonce}' 'strict-dynamic'` + (dev ? " 'unsafe-eval'" : ""),
    "script-src-attr 'none'",
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    // next/image emits a single color:transparent declaration on the icon.
    ...(dev ? [] : ["style-src-attr 'unsafe-hashes' 'sha256-zlqnbDt84zf1iSefLU/ImC54isoprH/MRiVZGskwexk='"]),
  ].join("; ");
  return { nonce, policy };
}
