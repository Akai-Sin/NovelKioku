import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import type { AuthConfig } from "../../src/infrastructure/postgres/session.ts";

type Deny = (token: string) => Promise<void>;

// Disposable Auth controls only. No response body, JWT or password in diagnostics.
export async function checkLifecycle(auth: AuthConfig, initial: string, refresh: string,
  deny: Deny, allow: (token: string) => Promise<void>) {
  assert.equal(auth.origin, "http://127.0.0.1:54321");
  const endpoint = auth.origin + "/auth/v1/";
  const headers = { apikey: auth.apiKey, "Content-Type": "application/json" };
  const call = (path: string, init: RequestInit) => fetch(endpoint + path, {
    ...init, signal: AbortSignal.timeout(5000), redirect: "error", cache: "no-store",
  });
  const bearer = (token: string) => ({ ...headers, Authorization: "Bearer " + token });
  const exchange = (value: string) => call("token?grant_type=refresh_token", {
    method: "POST", headers, body: JSON.stringify({ refresh_token: value }),
  });
  const user = (token: string) => call("user", { headers: bearer(token) });

  // Auth issued this token before the workflow. Wait out the entire test TTL,
  // independently of the JWT payload and without manipulating any host clock.
  await delay(61000);
  const expired = await user(initial);
  assert.ok([401, 403].includes(expired.status), "Expired token accepted");
  await deny(initial);
  const rotated = await exchange(refresh);
  assert.equal(rotated.status, 200);
  const next: unknown = await rotated.json();
  assert.ok(next && typeof next === "object" &&
    "access_token" in next && typeof next.access_token === "string" && next.access_token !== initial &&
    "refresh_token" in next && typeof next.refresh_token === "string" && next.refresh_token.length > 0 &&
    next.refresh_token !== refresh && "expires_in" in next && next.expires_in === 60);
  await allow(next.access_token);
  console.log("AUTH_EXPIRY_ROTATION_OK ttl=60");

  const start = performance.now();
  const logout = await call("logout?scope=local", { method: "POST", headers: bearer(next.access_token) });
  assert.equal(logout.status, 204);
  const after = await user(next.access_token);
  const elapsed = Math.ceil(performance.now() - start);
  assert.ok(elapsed < 30000 && [401, 403].includes(after.status), "Expected live session denial after logout");
  await deny(next.access_token);
  for (const value of [next.refresh_token, refresh]) {
    const revoked = await exchange(value);
    assert.ok([400, 401, 403].includes(revoked.status), "Refresh after logout accepted");
  }
  console.log("AUTH_LOGOUT_REVOKED_OK", { userStatus: after.status, logoutAndProbeMs: elapsed });
}
