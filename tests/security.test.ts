import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

test("the twelve reviewed migration contents remain unchanged", () => {
  const files = readdirSync("supabase/migrations").filter(path => path.endsWith(".sql")).sort();
  assert.deepEqual(files.map(path => createHash("sha256")
    .update(readFileSync("supabase/migrations/"+path,"utf8").replaceAll("\r\n","\n")).digest("hex")), [
    "b684e4b288be1c7119bcdc2646596073eed19b79e61ffaf535b06032fef363ef",
    "13a6914c8467ce26ce7c5745905be9ab66aff9eb74ad110c85867d8c21ee4102",
    "42892afb79cd9df99ac608ec2b5ac8061782b2acc510db619f7dd64ff7941020",
    "292bc202cf50ab68396ae89115dfe71b0a425e171b55d29ff159a5da76eef44f",
    "07743dda0c32daacfe15283f96d9c52360d68c1bac6a40ab385d8759eb2ae7b0",
    "73c92d5ff2a48efd59eb1fdf7506dea23c5c85b77eb90f00725408452bbff669",
    "3b4b2a5a3015fd679b1309e675d55e6f0b9247e0cfcd8154ed4d630dc0285e6e",
    "2e6ddaae2792a960ea7d8459229c673111c0d07aff1d56f7b329ed3ac0934cda",
    "df6958f88debf82a890718af656fd61815bae6538c61db1fe0efb2596f8cd970",
    "f9db8b3cd6e60663e3ab8cb5195db2c8380ea94b810e57a3a80165241614f516",
    "8924c2856f05f54596c61f2cbc7f41f4fbb866d87028fc9495e79860ba27826e",
    "767a9707aa5e7a9873f4f5e2d090a9d3c13fab8c739d2f458bb715ebda8f59c6",
  ]);
});

const restrictedPath = /(?:^|\/)\.env(?!\.example$)(?:\.|$)|\.(?:nkr|nkb|dpapi|pem|key)$|(?:^|\/)client_secret[^/]*\.json$/i;

test("operator archives and credentials stay outside the source tree", () => {
  const privatePaths = ["daily/archive.nkb", "archive.nkr", "local/account.dpapi",
    "client_secret_example.json", "downloads/client_secret.json", "daily/ARCHIVE.NKB"];
  for (const path of privatePaths) assert.ok(restrictedPath.test(path));
  const allowed = [".env.example", "package.json", "scripts/recovery/drive-store.ts"];
  for (const path of allowed) assert.ok(!restrictedPath.test(path));
  const ignored = execFileSync("git", ["-c", "core.ignoreCase=false", "check-ignore", "--no-index", "--stdin", "-z"], {
    input: [...privatePaths, ...allowed].join("\0") + "\0", encoding: "utf8",
  });
  assert.deepEqual(ignored.split("\0").filter(Boolean), privatePaths);
});

test("tracked files avoid credential material and CI stays read-only", () => {
  const paths = execFileSync("git",["ls-files","-z"],{encoding:"utf8"}).split("\0").filter(Boolean);
  assert.ok(paths.includes("pnpm-lock.yaml"));
  const credential = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{24,}|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|postgres(?:ql)?:\/\/[^\s/:]+:[^\s@]{8,}@|eyJ[\w-]{16,}\.eyJ[\w-]{16,}\.[\w-]{20,}/;
  for (const path of paths) {
    assert.ok(!restrictedPath.test(path),"Restricted file tracked");
    const source = readFileSync(path,"utf8");
    assert.ok(!credential.test(source),"Credential signature detected (redacted)");
    if (path.startsWith("src/")) {
      // Only the three reviewed inventory records may use the runtime console.
      const reviewed = path === "src/infrastructure/runtime-inventory.ts"
        ? source.replace(/\s+/g, " ")
          .replace('console.info( "NK_RUNTIME " + JSON.stringify({ scope, files, links, digest, count: packages.length, native, }), );', "")
          .replace('console.info( "NK_MODULES " + JSON.stringify({ scope, i, packages: packages.slice(i, i + 15) }), );', "")
          .replace('console.info("NK_RUNTIME " + JSON.stringify({ scope, incomplete: true }));', "")
        : source;
      assert.ok(!/console\.|NEXT_PUBLIC_/.test(reviewed),"Review client environment and runtime logging");
    }
  }
  const ci = readFileSync(".github/workflows/ci.yml","utf8").replaceAll("\r\n","\n");
  assert.ok(ci.includes("permissions:\n  contents: read\n") && ci.includes("persist-credentials: false"));
  const trust = "github.event_name == 'push' && github.ref == 'refs/heads/main'";
  for (const action of ["restore", "save"]) {
    const steps = ci.split("      - name: ").filter((step) =>
      step.includes("uses: actions/cache/" + action + "@"),
    );
    assert.equal(steps.length, 1);
    assert.ok(steps[0]?.includes("if: " + trust));
    assert.ok(steps[0]?.includes("path: .next/cache/turbopack"));
  }
  assert.ok(ci.includes("steps.turbo.outputs.cache-matched-key == ''"));
  assert.ok(ci.includes("steps.turbo.outputs.cache-primary-key != ''"));
  assert.ok(ci.includes("hashFiles('src/**', 'public/**')"));
  assert.ok(ci.includes("steps.window.outputs.week"));
  assert.ok(!ci.includes("uses: actions/cache@"));
  assert.ok(!/secrets\s*[.[]|pull_request_target|contents:\s*write/.test(ci));
  for (const line of ci.split("\n").filter(line => line.includes("uses:"))) {
    assert.ok(/uses: actions\/[a-z-]+(?:\/(?:restore|save))?@[0-9a-f]{40}(?: |$)/.test(line));
  }
});
