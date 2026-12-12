import "server-only";
import { isRevisionId } from "../../modules/storage/revision-validation.ts";

export interface AuthConfig {
  readonly origin: string;
  readonly apiKey: string;
}

// Only a server-configured Supabase Auth endpoint can establish the subject.
// Never decode unverified claims or accept a request-provided user object.
export async function verifyOwner(
  config: AuthConfig,
  accessToken: string,
): Promise<string> {
  try {
    if (
      !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(config.origin) &&
      config.origin !== "http://127.0.0.1:54321"
    )
      throw new Error();
    if (
      typeof accessToken !== "string" ||
      accessToken.length > 16384 ||
      !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(accessToken)
    )
      throw new Error();
    const response = await fetch(config.origin + "/auth/v1/user", {
      headers: {
        apikey: config.apiKey,
        Authorization: "Bearer " + accessToken,
      },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      cache: "no-store",
    });
    if (response.status !== 200) throw new Error();
    const user: unknown = await response.json();
    if (
      user &&
      typeof user === "object" &&
      "id" in user &&
      isRevisionId(user.id) &&
      "role" in user &&
      user.role === "authenticated" &&
      "is_anonymous" in user &&
      user.is_anonymous === false
    )
      return user.id;
  } catch {
    // Never propagate provider messages, headers, tokens or response bodies.
  }
  throw new Error("SESSION_REQUIRED");
}
