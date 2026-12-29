import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  activeProbe,
  inspectModules,
} from "../src/infrastructure/runtime-inventory.ts";

test("runtime inventory requires a matching, short-lived operator probe", () => {
  const key = "a".repeat(32);
  const now = Date.now();
  const config = (delay: number) => String(now + delay) + "." + key;
  assert.equal(activeProbe(undefined, null, now), false);
  assert.equal(activeProbe(config(1), null, now), false);
  assert.equal(activeProbe(config(1), "b".repeat(32), now), false);
  assert.equal(activeProbe(config(0), key, now), false);
  assert.equal(activeProbe(config(3600001), key, now), false);
  assert.equal(activeProbe(config(1000), key, now), true);
});

test("runtime inventory hashes physical module binaries without following directory links or printing paths", () => {
  const root = mkdtempSync(join(tmpdir(), "nk-probe-"));
  try {
    const modules = join(root, "node_modules");
    const pkg = join(
      modules,
      ".pnpm",
      "fixture",
      "node_modules",
      "@img",
      "fixture",
    );
    mkdirSync(pkg, { recursive: true });
    writeFileSync(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "@img/fixture",
        version: "1.2.3",
        secret: "private",
      }),
    );
    writeFileSync(join(pkg, "fixture.so.1"), "abc");
    writeFileSync(join(root, "private.node"), "private");
    symlinkSync(root, join(modules, "alias"), "junction");
    const result = inspectModules(root);
    assert.deepEqual(result.packages, ["@img/fixture@1.2.3"]);
    assert.deepEqual(result.native, [
      [
        "fixture.so.1",
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      ],
    ]);
    assert.equal(result.links, 1);
    assert.equal(JSON.stringify(result).includes(root), false);
    writeFileSync(join(pkg, "package.json"), "{");
    assert.throws(() => inspectModules(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
