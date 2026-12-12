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

export async function verifyOwner(config: AuthConfig, accessToken: string): Promise<string> {
  try {
    if (!validOrigin(config.origin) || typeof accessToken !== "string" ||
        accessToken.length > 16384 || !tokenPattern.test(accessToken)) throw new Error();
    const response = await fetch(config.origin + "/auth/v1/user", {
      headers: { apikey: config.apiKey, Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(5000), redirect: "error", cache: "no-store",
    });
    if (response.status !== 200) throw new Error();
    const user: unknown = await response.json();
    if (user && typeof user === "object" &&
        "id" in user && isRevisionId(user.id) &&
        "role" in user && user.role === "authenticated" &&
        "is_anonymous" in user && user.is_anonymous === false &&
        liveClaims(accessToken, user.id)) return user.id;
  } catch {
    // No provider messages, headers, tokens or response bodies escape this boundary.
  }
  throw new Error("SESSION_REQUIRED");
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
