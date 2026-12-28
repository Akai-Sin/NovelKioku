import "server-only";
import { recoveryEmail } from "../../lib/recovery.ts";
import { sealAddress } from "./address-box.ts";
import { createHash, randomBytes } from "node:crypto";
import { record } from "../../lib/story.ts";
import { username } from "../../lib/credentials.ts";

type Mac = (domain: string, value: string) => string;
const redirect = "https://novelkioku.com/google";
export function googleStart(
  client: string,
  mac: Mac,
  handle: string,
  name: string,
  binding = "",
) {
  const verifier = randomBytes(32).toString("base64url");
  const flow = [verifier, Date.now() + 300000, name, binding].join(".");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client,
    redirect_uri: redirect,
    response_type: "code",
    scope: "openid email",
    prompt: "select_account",
    state: mac("google-flow", flow + "." + handle),
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return { url: url.href, flow };
}

export async function googleFinish(
  client: string,
  secret: string,
  mac: Mac,
  handle: string,
  flow: string,
  state: unknown,
  code: unknown,
) {
  const [verifier, expiry, name, binding, ...rest] = flow.split(".");
  if (
    !verifier ||
    !expiry ||
    name === undefined ||
    rest.length ||
    (binding && !/^[0-9a-f-]{36}$/.test(binding)) ||
    !/^\d{13}$/.test(expiry) ||
    Number(expiry) <= Date.now() ||
    (name && username(name) !== name) ||
    state !== mac("google-flow", flow + "." + handle) ||
    typeof code !== "string" ||
    !code ||
    code.length > 1024
  )
    return;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: client,
      client_secret: secret,
      redirect_uri: redirect,
      grant_type: "authorization_code",
      code_verifier: verifier,
      code,
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return;
  const tokens: unknown = await response.json();
  if (
    !record(tokens) ||
    typeof tokens.access_token !== "string" ||
    !tokens.access_token
  )
    return;
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: "Bearer " + tokens.access_token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!info.ok) return;
  const user: unknown = await info.json();
  if (
    !record(user) ||
    typeof user.sub !== "string" ||
    !/^[-_a-zA-Z0-9.]{1,255}$/.test(user.sub)
  )
    return;
  const identity = mac("google-sub", user.sub);
  const email =
    user.email_verified === true ? recoveryEmail(user.email) : undefined;
  return {
    identity,
    name,
    binding: binding || undefined,
    box: email ? sealAddress(mac, "google:" + identity, email) : null,
  };
}

// Supabase verifies the one-time token internally. No link is sent or returned to the browser.
export async function adminGrant(origin: string, email: string, id: string) {
  const key = process.env.NK_RECOVERY_ADMIN;
  const local = origin === "http://127.0.0.1:54321";
  if (
    !key ||
    (!local &&
      (!key.startsWith("sb_secret_") ||
        process.env.VERCEL_ENV !== "production"))
  )
    throw Error("AUTH_DISABLED");
  const result = await fetch(origin + "/auth/v1/admin/generate_link", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      apikey: key,
      ...(local ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ type: "magiclink", email }),
  });
  if (!result.ok) throw Error("AUTH_DENIED");
  const body: unknown = await result.json();
  if (
    !record(body) ||
    body.id !== id ||
    body.email !== email ||
    typeof body.hashed_token !== "string" ||
    !body.hashed_token
  )
    throw Error("AUTH_DENIED");
  return body.hashed_token;
}
