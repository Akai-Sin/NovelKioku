import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inventory } from "../scripts/build-inventory.ts";

test("inventory distinguishes bundled inputs, traced packages and native bytes", (t) => {
  const root = mkdtempSync(join(tmpdir(), "nk-inventory-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(name: string, body: unknown) {
    const path = join(root, name);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, JSON.stringify(body));
  }
  const info = {
    version: "1.0.0",
    license: "MIT",
    privateData: "ignored-value",
  };
  put("package.json", { dependencies: { app: "1.0.0" } });
  put("node_modules/app/package.json", { ...info, name: "app" });
  const dir = "node_modules/.pnpm/example/node_modules/@example/native";
  put(dir + "/package.json", { ...info, name: "@example/native" });
  put(dir + "/lib.so.1", 1);
  assert.throws(() => inventory(root));
  const trace = ".next/server/app/page.js.nft.json";
  const file = "../../../" + dir + "/lib.so.1";
  put(trace, { files: [file, file, "../../../.env.local"] });
  const result = inventory(root);
  assert.equal(result.packages.length, 2);
  assert.equal(result.packages.find((p) => p.direct)?.traced, false);
  assert.equal(result.packages.find((p) => p.traced)?.name, "@example/native");
  assert.equal(result.native.length, 1);
  assert.equal(
    result.native[0]?.sha256,
    "6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b",
  );
  assert.doesNotMatch(
    JSON.stringify(result),
    /ignored-value|nk-inventory-|\.env/,
  );
  put(trace, { files: [false] });
  assert.throws(() => inventory(root));
  put(trace, { files: [file] });
  put(dir + "/package.json", { ...info, name: "bad\nlog" });
  assert.throws(() => inventory(root));
});
