import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { project, healthStatus, sourceUrl } from "../src/lib/project.ts";

test("development catalog is distinct from the synthetic preview", () => {
  assert.equal(project.name, "NovelKioku");
  assert.equal("demoOnly" in project, false);
});
test("health response exposes no infrastructure information", () => {
  assert.deepEqual(healthStatus(), { status: "ok", stage: "development" });
});
test("source links select only full commit IDs at the fixed public origin", () => {
  const repo = "https://github.com/Akai-Sin/NovelKioku";
  const sha = "a".repeat(40);
  assert.equal(sourceUrl(sha), repo + "/tree/" + sha);
  for (const ref of [undefined, "", "main", sha.slice(1), sha + "/../", "https://example.org"]) {
    assert.equal(sourceUrl(ref), repo);
  }
});
test("package is private and strict TypeScript is enabled", () => {
  const pkg: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const ts: unknown = JSON.parse(readFileSync(new URL("../tsconfig.json", import.meta.url), "utf8"));
  assert.ok(typeof pkg === "object" && pkg !== null && "private" in pkg);
  assert.equal(pkg.private, true);
  assert.ok("type" in pkg);
  assert.equal(pkg.type, "module");
  assert.ok("license" in pkg);
  assert.equal(pkg.license, "AGPL-3.0-only");
  assert.ok(typeof ts === "object" && ts !== null && "compilerOptions" in ts);
  const options = ts.compilerOptions;
  assert.ok(typeof options === "object" && options !== null && "strict" in options && "allowJs" in options);
  assert.equal(options.strict, true);
  assert.equal(options.allowJs, false);
  for (const flag of [
    "noUncheckedIndexedAccess",
    "exactOptionalPropertyTypes",
    "noUnusedLocals",
    "noUnusedParameters",
  ] as const) {
    assert.ok(Object.hasOwn(options, flag), "Missing compiler option: " + flag);
    assert.equal(Object.getOwnPropertyDescriptor(options, flag)?.value, true, "Compiler option must be enabled: " + flag);
  }
});
test("environment file template contains no credentials", () => {
  const env = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.ok(env.split("\n").every((line) => !line.trim() || line.trim().startsWith("#")));
});

test("TypeScript is the primary language in application, test and script directories", () => {
  // A future justified JavaScript exception must be explicitly reviewed and allowlisted here.
  const exceptions = new Set<string>();
  for (const directory of ["src", "tests", "scripts"]) {
    const files = readdirSync(new URL("../" + directory + "/", import.meta.url), { encoding: "utf8", recursive: true });
    for (const file of files) {
      const path = directory + "/" + file.replaceAll("\\", "/");
      if (/\.(?:js|jsx|mjs|cjs)$/i.test(path)) {
        assert.ok(exceptions.has(path), "Undocumented JavaScript exception: " + path);
      }
    }
  }
});


test("project license includes the complete AGPL v3 text and network-source provision", () => {
  const license = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
  assert.match(license, /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(license, /Version 3, 19 November 2007/);
  assert.match(license, /13\. Remote Network Interaction/);
  assert.match(license, /END OF TERMS AND CONDITIONS/);
  assert.ok(license.length > 33000);
});
