import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const api = "http://127.0.0.1:54321";
const apikey = process.env.NK_TEST_KEY;
assert.ok(apikey);

const signup = await fetch(api + "/auth/v1/signup", {
  method: "POST",
  headers: { apikey, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "nk-probe@example.com", password: randomUUID() }),
});
assert.equal(signup.status, 200, "Local Auth signup failed");
const session: unknown = await signup.json();
assert.ok(session && typeof session === "object" && "access_token" in session);
assert.ok(typeof session.access_token === "string" && session.access_token.length > 0);

for (const [role, token] of [
  ["anon", apikey],
  ["authenticated", session.access_token],
] as const) {
  const headers: Record<string, string> = { apikey, Authorization: `Bearer ${token}` };
  const rest = api + "/rest/v1/";
  const index = await fetch(rest, { headers });
  assert.equal(index.status, 200, `${role} API control failed`);
  assert.doesNotMatch(await index.text(), /novelkioku_private/);
  const response = await fetch(rest + "novels?limit=0", {
    headers: { ...headers, "Accept-Profile": "novelkioku_private" },
  });
  assert.equal(response.status, 406);
  const error: unknown = await response.json();
  assert.ok(error && typeof error === "object" && "code" in error && error.code === "PGRST106");
  console.log(`${role} private schema denied by PostgREST`);
}
