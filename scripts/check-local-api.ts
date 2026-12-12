import { checkWorkflow } from "../tests/support/composed-storage.ts";
import assert from "node:assert/strict";
import { verifyOwner } from "../src/infrastructure/postgres/session.ts";
import { randomUUID } from "node:crypto";

const api = "http://127.0.0.1:54321";
const apikey = process.env.NK_TEST_KEY;
assert.ok(apikey);

// Fixed loopback origin, bounded requests, no redirects or response/token logging.
function localFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(api + path, { ...init, signal: AbortSignal.timeout(10000), redirect: "error" });
}

async function expectPostgrestError(response: Response, status: number, code: string): Promise<void> {
  assert.equal(response.status, status, `Unexpected HTTP status for ${code}`);
  const error: unknown = await response.json();
  assert.ok(error && typeof error === "object" && "code" in error && error.code === code,
    `Unexpected PostgREST error code (expected ${code})`);
}

const signup = await localFetch("/auth/v1/signup", {
  method: "POST",
  headers: { apikey, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "nk-probe@example.com", password: randomUUID(), data: { owner_id: randomUUID() } }),
});
assert.equal(signup.status, 200, "Local Auth signup failed");
const session: unknown = await signup.json();
assert.ok(session && typeof session === "object" && "access_token" in session);
assert.ok(typeof session.access_token === "string" && session.access_token.length > 0);
const identity = await localFetch("/auth/v1/user", {
  headers: { apikey, Authorization: `Bearer ${session.access_token}` },
});
assert.equal(identity.status, 200, "Local Auth session control failed");
const user: unknown = await identity.json();
assert.ok(user && typeof user === "object" && "id" in user && typeof user.id === "string" &&
  user.id.length > 0 && "email" in user && user.email === "nk-probe@example.com",
  "Unexpected synthetic session identity");


const auth = { origin: api, apiKey: apikey };
assert.equal(await verifyOwner(auth, session.access_token), user.id);
await assert.rejects(verifyOwner(auth, session.access_token + "invalid"), /SESSION_REQUIRED/);
assert.ok("user_metadata" in user && user.user_metadata && typeof user.user_metadata === "object" &&
  "owner_id" in user.user_metadata && user.user_metadata.owner_id !== user.id);
console.log("SUPABASE_VERIFIED_OWNER_OK");

for (const [role, token] of [
  ["anon", apikey],
  ["authenticated", session.access_token],
] as const) {
  const headers: Record<string, string> = { apikey, Authorization: `Bearer ${token}` };
  const rest = "/rest/v1/";
  const index = await localFetch(rest, { headers });
  assert.equal(index.status, 200, `${role} API control failed`);
  assert.doesNotMatch(await index.text(), /novelkioku_private/);
  const response = await localFetch(rest + "novels?limit=0", {
    headers: { ...headers, "Accept-Profile": "novelkioku_private" },
  });
  await expectPostgrestError(response, 406, "PGRST106");

  // The real private function must be absent in public and unreachable by profile.
  // GET uses Accept-Profile; POST uses Content-Profile.
  const rpc = rest + "rpc/publication";
  await expectPostgrestError(await localFetch(rpc, {
    headers: { ...headers, "Accept-Profile": "public" },
  }), 404, "PGRST202");
  await expectPostgrestError(await localFetch(rpc, {
    headers: { ...headers, "Accept-Profile": "novelkioku_private" },
  }), 406, "PGRST106");
  await expectPostgrestError(await localFetch(rpc, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", "Content-Profile": "public" },
    body: "{}",
  }), 404, "PGRST202");
  await expectPostgrestError(await localFetch(rpc, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", "Content-Profile": "novelkioku_private" },
    body: "{}",
  }), 406, "PGRST106");
  console.log(`${role} private schema and RPC routes denied by PostgREST`);
}


// Try to impersonate the first owner through editable metadata.
const second = await localFetch("/auth/v1/signup", {
  method: "POST",
  headers: { apikey, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "nk-second@example.com", password: randomUUID(), data: { owner_id: user.id } }),
});
assert.equal(second.status, 200, "Second local signup failed");
const peer: unknown = await second.json();
assert.ok(peer && typeof peer === "object" && "access_token" in peer && typeof peer.access_token === "string");
const peerId = await verifyOwner(auth, peer.access_token);
assert.notEqual(peerId, user.id);
assert.ok("refresh_token" in session && typeof session.refresh_token === "string" && session.refresh_token);
assert.ok("expires_in" in session && session.expires_in === 60);
const anonymous = await localFetch("/auth/v1/signup", {
  method: "POST", headers: { apikey, "Content-Type": "application/json" }, body: "{}",
});
assert.equal(anonymous.status, 200);
const guest: unknown = await anonymous.json();
assert.ok(guest && typeof guest === "object" && "access_token" in guest && typeof guest.access_token === "string" &&
  "user" in guest && guest.user && typeof guest.user === "object" && "is_anonymous" in guest.user &&
  guest.user.is_anonymous === true);
await checkWorkflow(auth, { id: user.id, token: session.access_token }, { id: peerId, token: peer.access_token },
  guest.access_token, session.refresh_token);
