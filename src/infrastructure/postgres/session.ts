import "server-only";
import { isRevisionId } from "../../modules/storage/revision-validation.ts";

export interface AuthConfig {
  readonly origin: string;
  readonly apiKey: string;
}

const tokenPattern = /^[\w-]+\.[\w-]+\.[\w-]+$/;

function validOrigin(origin: string) {
  return typeof origin === "string" && (origin === "http://127.0.0.1:54321" ||
    /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin));
}

// Additional restrictions only after Auth has verified this exact bearer.
// A session ID alone never establishes identity or admission.
function liveClaims(token: string, subject: string) {
  const payload = token.split(".")[1];
  if (!payload) return false;
  const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  return !!claims && typeof claims === "object" &&
    "sub" in claims && claims.sub === subject &&
    "session_id" in claims && isRevisionId(claims.session_id) &&
    "iat" in claims && typeof claims.iat === "number" && Number.isSafeInteger(claims.iat) &&
    "exp" in claims && typeof claims.exp === "number" && Number.isSafeInteger(claims.exp) &&
    claims.iat <= now + 30 && claims.exp > now && claims.exp > claims.iat && claims.exp - claims.iat <= 3600;
}

// Bound decoded bytes even when the response is compressed or chunked.
async function profile(response: Response, signal: AbortSignal): Promise<unknown> {
  const limit = 64 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw new Error();
  const bytes = new Uint8Array(limit);
  let offset = 0;
  let complete = false;
  try {
    if (response.status !== 200 || response.redirected ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json" ||
        Number(response.headers.get("content-length")) > limit) throw new Error();
    while (true) {
      const chunk = await reader.read();
      signal.throwIfAborted();
      if (chunk.done) break;
      if (chunk.value.length > limit - offset) throw new Error();
      bytes.set(chunk.value,offset);
      offset += chunk.value.length;
    }
    complete = true;
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,offset)));
  } finally {
    if (!complete) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function verifiedUser(config: AuthConfig, accessToken: string) {
  try {
    if (!validOrigin(config.origin) || typeof accessToken !== "string" ||
        accessToken.length > 16384 || !tokenPattern.test(accessToken)) throw new Error();
    const signal = AbortSignal.timeout(5000);
    const response = await fetch(config.origin + "/auth/v1/user", {
      headers: { apikey: config.apiKey, Authorization: "Bearer " + accessToken },
      signal, redirect: "error", cache: "no-store",
    });
    const user = await profile(response, signal);
    if (user && typeof user === "object" &&
        "id" in user && isRevisionId(user.id) &&
        "role" in user && user.role === "authenticated" &&
        "is_anonymous" in user && user.is_anonymous === false &&
        liveClaims(accessToken, user.id)) {
      const factors = "factors" in user ? user.factors : [];
      if (!Array.isArray(factors)) throw new Error();
      const verified: string[] = [];
      const pending: string[] = [];
      for (const item of factors as unknown[]) {
        if (!item || typeof item !== "object" || !("id" in item) || !isRevisionId(item.id) ||
          !("status" in item) || !("factor_type" in item) || item.factor_type !== "totp") throw new Error();
        if (item.status === "verified") verified.push(item.id);
        else if (item.status === "unverified") pending.push(item.id);
        else throw new Error();
      }
      const claims: unknown = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString());
      const elevated = !!claims && typeof claims === "object" && "aal" in claims && claims.aal === "aal2";
      return {id:user.id, verified, pending, elevated};
    }
  } catch {
    // No provider messages, headers, tokens or response bodies escape this boundary.
  }
  throw new Error("SESSION_REQUIRED");
}

export async function verifyOwner(config: AuthConfig, accessToken: string): Promise<string> {
  const user = await verifiedUser(config, accessToken);
  if (user.verified.length && !user.elevated) throw new Error("SESSION_REQUIRED");
  return user.id;
}

export function createAdmission(config: AuthConfig, admittedOwner: string) {
  if (!isRevisionId(admittedOwner) || !validOrigin(config?.origin) ||
      typeof config.apiKey !== "string" || !config.apiKey.trim() ||
      (config.origin !== "http://127.0.0.1:54321" && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.apiKey))) {
    throw new Error("ADMISSION_CONFIG");
  }
  const auth = { origin: config.origin, apiKey: config.apiKey };
  return async (token: string) => {
    const verified = await verifyOwner(auth, token);
    if (verified !== admittedOwner) throw new Error("SESSION_REQUIRED");
    return verified;
  };
}
