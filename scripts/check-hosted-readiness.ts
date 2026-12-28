// Manual public GETs only. Never send browser cookies, credentials or provider configuration.
import assert from "node:assert/strict";
import { sourceUrl } from "../src/lib/project.ts";

const commit = process.argv[2];
if (!commit || !/^[a-f0-9]{40}$/.test(commit))
  throw Error("Expected full deployed Git SHA");
const source = sourceUrl(commit);
async function get(url: string) {
  const response = await fetch(url, {
    redirect: "manual",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (new URL(url).hostname === "www.novelkioku.com") {
    assert.equal(response.status, 308);
    assert.equal(
      response.headers.get("location"),
      "https://novelkioku.com" + new URL(url).pathname,
    );
  } else assert.equal(response.status, 200);
  return response;
}
for (const host of ["novelkioku.com", "www.novelkioku.com"]) {
  const failures: string[] = [];
  for (const path of ["/api/health", "/login", "/account", "/preview"]) {
    const r = await get("https://" + host + path);
    if (host === "www.novelkioku.com") {
      await r.body?.cancel();
      continue;
    }
    const headers = r.headers;
    const csp = headers.get("content-security-policy") ?? "";
    const cache = headers.get("cache-control") ?? "";
    if (
      !headers.has("strict-transport-security") ||
      headers.get("x-frame-options") !== "DENY" ||
      headers.get("x-content-type-options") !== "nosniff" ||
      headers.get("referrer-policy") !== "no-referrer" ||
      !csp.includes("frame-ancestors 'none'") ||
      !csp.includes("object-src 'none'") ||
      !cache.includes("no-store")
    )
      failures.push(path + " headers");
    if (path === "/api/health") {
      const data: unknown = await r.json();
      if (
        !data ||
        typeof data !== "object" ||
        Object.keys(data).length !== 2 ||
        !("status" in data) ||
        data.status !== "ok" ||
        !("stage" in data) ||
        data.stage !== "development"
      )
        failures.push(path + " contract");
    } else {
      if (!cache.includes("private")) failures.push(path + " privacy");
      const html = await r.text();
      if (
        !html.includes('href="' + source + '"') ||
        !html.includes(
          'href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE"',
        )
      )
        failures.push(path + " source");
    }
  }
  console.log(host, failures.length ? failures : "PASS");
  if (failures.length) process.exitCode = 1;
}
const repository = "https://api.github.com/repos/Akai-Sin/NovelKioku";
for (const path of [
  "/git/commits/" + commit,
  "/contents/LICENSE?ref=" + commit,
]) {
  const r = await get(repository + path);
  await r.body?.cancel();
}
console.log("PUBLIC_COMMIT_AND_LICENSE_OK");
