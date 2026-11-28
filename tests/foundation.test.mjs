import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project, healthStatus } from "../src/lib/project.mjs";

test("foundation is demo-only", () => {
  assert.equal(project.name, "NovelKioku");
  assert.equal(project.demoOnly, true);
  assert.equal(project.phase, 1);
});
test("health response exposes no infrastructure information", () => {
  assert.deepEqual(healthStatus(), { status: "ok", stage: "foundation" });
});
test("package is private and strict TypeScript is enabled", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  const ts = JSON.parse(readFileSync(new URL("../tsconfig.json", import.meta.url)));
  assert.equal(pkg.private, true);
  assert.equal(ts.compilerOptions.strict, true);
});
test("environment file template contains no credentials", () => {
  const env = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.ok(env.split("\n").every((line) => !line.trim() || line.trim().startsWith("#")));
});
