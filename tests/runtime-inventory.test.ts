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
  probeRuntime,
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

test("only reviewed fields reach the operator log, once per instance", (t) => {
  const root = mkdtempSync(join(tmpdir(), "nk-log-"));
  const saved = { ...process.env };
  const key = "c".repeat(32);
  try {
    const folder = join(root, "node_modules", "fixture");
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, "package.json"),
      JSON.stringify({
        name: "fixture",
        version: "1.0.0",
        privateField: "omitted",
      }),
    );
    t.mock.method(process, "cwd", () => root);
    const lines: string[] = [];
    t.mock.method(console, "info", (line: string) => lines.push(line));
    process.env.VERCEL = "1";
    process.env.NK_RUNTIME_PROBE = String(Date.now() + 60000) + "." + key;
    probeRuntime("api", new Headers());
    assert.equal(lines.length, 0);
    const headers = new Headers({ "x-nk-probe": key, cookie: "private" });
    probeRuntime("api", headers);
    probeRuntime("api", headers);
    assert.equal(lines.length, 2);
    assert.match(
      lines[0] ?? "",
      /^NK_RUNTIME \{"scope":"api","files":1,"links":0,"digest":"[a-f0-9]{64}","count":1,"native":\[\]\}$/,
    );
    assert.equal(
      lines[1],
      'NK_MODULES {"scope":"api","i":0,"packages":["fixture@1.0.0"]}',
    );
  } finally {
    for (const field of ["VERCEL", "NK_RUNTIME_PROBE"]) {
      const value = saved[field];
      if (value === undefined) delete process.env[field];
      else process.env[field] = value;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
