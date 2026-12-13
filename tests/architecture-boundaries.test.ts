import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { boundaryRule, inspectSource } from "./support/architecture-boundaries.ts";

test("application source obeys architecture dependency boundaries", () => {
  const root = new URL("../", import.meta.url);
  const paths = readdirSync(new URL("src/", root), { encoding: "utf8", recursive: true });
  const violations: string[] = [];
  for (const entry of paths) {
    const file = "src/" + entry.replaceAll("\\", "/");
    if (!/\.tsx?$/.test(file)) continue;
    for (const violation of inspectSource(file, readFileSync(new URL(file, root), "utf8"))) {
      violations.push(file + ":" + violation.line + " " + violation.specifier + " — " + violation.rule);
    }
  }
  assert.deepEqual(violations, []);
});

test("same-feature, shared and current server-native dependencies are permitted", () => {
  assert.equal(boundaryRule("src/modules/storage/chapter-service.ts", "./contracts"), undefined);
  assert.equal(boundaryRule("src/modules/storage/chapter-service.ts", "node:crypto"), undefined);
  assert.equal(boundaryRule("src/modules/storage/chapter-service.ts", "@/lib/project"), undefined);
  assert.equal(boundaryRule("src/app/page.tsx", "@/lib/project"), undefined);
  assert.equal(boundaryRule("src/app/layout.tsx", "./globals.css"), undefined);
  assert.equal(boundaryRule("src/app/layout.tsx", "react"), undefined);
});

test("provider SDKs, UI dependencies and cross-feature imports are rejected in core", () => {
  const file = "src/modules/library/catalog.ts";
  for (const specifier of ["@supabase/supabase-js", "@aws-sdk/client-s3", "next", "react",
    "@/app/page", "@/infrastructure/r2/client", "../reader/service.ts"]) {
    assert.ok(boundaryRule(file, specifier), specifier);
  }
});

test("only the R2 adapter may use the reviewed storage boundary and SDK", () => {
  const adapter = "src/infrastructure/r2/client.ts";
  for (const specifier of ["@aws-sdk/client-s3", "@smithy/node-http-handler",
    "../../modules/storage/contracts.ts", "../../modules/storage/revision-validation.ts"]) {
    assert.equal(boundaryRule(adapter, specifier), undefined);
  }
  assert.ok(boundaryRule(adapter, "@/modules/storage/chapter-service.ts"));
  for (const path of ["@/infrastructure/r2/client", "@aws-sdk/client-s3", "@smithy/node-http-handler"]) {
    assert.ok(boundaryRule("src/app/page.tsx", path));
  }
});

test("prototype isolation and test-only adapter isolation apply to relative and alias imports", () => {
  for (const specifier of ["@/modules/storage/chapter-service", "../modules/storage/chapter-service.ts",
    "../../tests/support/storage-prototype.ts", "@/../tests/support/storage-prototype"]) {
    assert.ok(boundaryRule("src/app/page.tsx", specifier), specifier);
  }
  assert.ok(boundaryRule("src/infrastructure/r2/client.ts", "@/modules/storage"));
  assert.ok(boundaryRule("src/lib/project.ts", "@/modules/library/catalog"));
  assert.ok(boundaryRule("src/infrastructure/r2/client.ts", "@/app/page"));
});

test("AST checks import declarations, reexports, import types, dynamic imports and require", () => {
  const source = [
    'import type { Metadata } from "next";',
    'export { client } from "@/infrastructure/r2/client";',
    'type X = import("react").ReactNode;',
    'void import("@supabase/supabase-js");',
    'const provider = require("@aws-sdk/client-s3");',
    'import adapter = require("@/app/page");',
  ].join("\n");
  const violations = inspectSource("src/modules/library/catalog.ts", source);
  assert.deepEqual(violations.map((v) => v.line), [1, 2, 3, 4, 5, 6]);
});

test("computed imports fail and comments and ordinary strings do not trigger import checks", () => {
  const source = [
    '// import x from "next";',
    'const example = \'import("next")\';',
    'void import(name);',
    'const adapter = require(name);',
    'void import(`node:crypto`);',
  ].join("\n");
  const violations = inspectSource("src/modules/storage/example.ts", source);
  assert.deepEqual(violations.map((v) => [v.line, v.specifier]), [[3, "<computed>"], [4, "<computed>"]]);
});

test("catalog composition uses the existing private entry and pool boundary", () => {
  assert.equal(boundaryRule("src/infrastructure/server.ts", "./postgres/catalog.ts"), undefined);
  assert.equal(boundaryRule("src/infrastructure/postgres/catalog.ts", "./pool.ts"), undefined);
  assert.ok(boundaryRule("src/infrastructure/postgres/catalog.ts", "postgres"));
  assert.equal(boundaryRule("src/infrastructure/server.ts", "./postgres/catalog-writer.ts"), undefined);
  assert.ok(boundaryRule("src/infrastructure/postgres/catalog-writer.ts", "postgres"));
  assert.equal(boundaryRule("src/infrastructure/server.ts", "./postgres/catalog-order.ts"), undefined);
  assert.ok(boundaryRule("src/infrastructure/postgres/catalog-order.ts", "postgres"));
  assert.equal(boundaryRule("src/infrastructure/server.ts", "./postgres/presentation.ts"), undefined);
  assert.ok(boundaryRule("src/infrastructure/postgres/presentation.ts", "postgres"));
  assert.ok(boundaryRule("src/infrastructure/postgres/chapter-head.ts","postgres"));
  for (const source of ["src/app/page.tsx", "src/app/_ui/private-shelf.ts", "src/modules/library/a.ts", "src/lib/project.ts"]) {
    for (const target of ["server.ts", "postgres/progress.ts", "postgres/bookmarks.ts", "postgres/drafts.ts", "postgres/history.ts", "postgres/chapter-head.ts", "postgres/catalog.ts", "postgres/catalog-writer.ts", "postgres/catalog-order.ts", "postgres/presentation.ts", "postgres/portable.ts", "postgres/pool.ts"])
      assert.ok(boundaryRule(source, "@/infrastructure/" + target));
  }
});
