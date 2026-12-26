import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import test from "node:test";

const files = new Set(
  execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean),
);
const docs = [...files].filter((file) => /\.md$/i.test(file));
const read = (file: string) => readFileSync(file, "utf8");
const map = "docs/README.md";

// GitHub-style ATX headings used in this repository, including duplicate titles.
function headings(source: string) {
  const ids = new Set<string>();
  for (const match of source.matchAll(/^#{1,6}[ \t]+(.+)$/gm)) {
    const base = match[0]
      .replace(/^#+/, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "")
      .replaceAll(" ", "-");
    let id = base;
    for (let n = 1; ids.has(id); n++) id = base + "-" + n;
    ids.add(id);
  }
  return ids;
}

test("documentation inventory, file case, local references and anchors", () => {
  const problems: string[] = [];
  const required = [
    "AGENTS.md",
    "ARCHITECTURE.md",
    "HANDOFF.md",
    "PROJECT_STATUS.md",
    "README.md",
    "ROADMAP.md",
    "SECURITY.md",
    "TESTING.md",
    "docs/DECISIONS.md",
    "docs/README.md",
    "docs/architecture-standard.md",
    "docs/history/CI_HISTORY.md",
    "docs/phases/01-foundation/phase-01-foundation.md",
    "docs/phases/01-foundation/phase-01-verification.md",
    "docs/phases/02-architecture/phase-02-acceptance.md",
    "docs/phases/02-architecture/phase-02-system-architecture.md",
    "docs/phases/03-storage/phase-03-03-codex-handoff.md",
    "docs/phases/03-storage/phase-03-04-codex-handoff.md",
    "docs/phases/03-storage/phase-03-database-storage.md",
    "docs/phases/03-storage/phase-03-measurement.md",
    "docs/phases/03-storage/phase-03-metadata-model.md",
    "docs/phases/03-storage/phase-03-providers.md",
    "docs/phases/03-storage/phase-03-publication.md",
    "docs/phases/03-storage/phase-03-r2.md",
    "docs/phases/03-storage/phase-03-recovery.md",
    "docs/phases/04-security/phase-04-admission.md",
    "docs/phases/04-security/phase-04-authorization.md",
    "docs/phases/04-security/phase-04-browser.md",
    "docs/phases/04-security/phase-04-encrypted-publication.md",
    "docs/phases/04-security/phase-04-encryption-design.md",
    "docs/phases/04-security/phase-04-independent-recovery.md",
    "docs/phases/04-security/phase-04-readiness.md",
    "docs/phases/04-security/phase-04-security-encryption.md",
    "docs/phases/05-design/phase-05-accessibility.md",
    "docs/phases/05-design/phase-05-component-guide.md",
    "docs/phases/05-design/phase-05-ui-design-system.md",
    "docs/phases/06-library/phase-06-novel-library.md",
    "docs/phases/07-reader/phase-07-novel-reader.md",
    "docs/phases/08-translation/phase-08-translation-studio.md",
    "docs/phases/09-sync/phase-09-search-sync-offline.md",
    "docs/phases/10-recovery/phase-10-backup-disaster-recovery.md",
    "docs/phases/11-audit/phase-11-acceptance.md",
    "docs/phases/11-audit/phase-11-performance-testing-audit.md",
    "docs/phases/11-audit/phase-11-security-audit.md",
    "docs/phases/12-release/phase-12-design-direction.md",
    "docs/phases/12-release/phase-12-production-release.md",
    "docs/policies/account-access.md",
    "docs/policies/member-publication.md",
    "docs/policies/security-overview.md",
    "docs/research/foundation-baseline.md",
    "src/modules/README.md",
  ];
  for (const file of required)
    if (!files.has(file)) problems.push("Missing " + file);
  const linked = new Set<string>();
  const sources = new Map(
    docs.map((file) => [
      file,
      read(file).replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, ""),
    ]),
  );
  const anchors = new Map(
    [...sources].map(([file, source]) => [file, headings(source)]),
  );
  let checked = 0;
  for (const [file, source] of sources) {
    if (!source.trim()) problems.push("Empty " + file);
    const links = source.matchAll(
      /\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(?:src|href)="([^"]+)"|^\[[^\]]+\]:\s+(\S+)/gm,
    );
    for (const link of links) {
      const url = link[1] ?? link[2] ?? link[3];
      assert.ok(url, "Missing link in " + file);
      if (/^(?:https?:|mailto:|\/\/)/i.test(url)) continue;
      checked++;
      const [path, fragment] = decodeURIComponent(url).split("#");
      const target = path
        ? posix.join(posix.dirname(file), path).replace(/\/$/, "")
        : file;
      if (file === map) linked.add(target);
      if (
        !files.has(target) &&
        ![...files].some((f) => f.startsWith(target + "/"))
      )
        problems.push(file + " → " + url);
      if (fragment && !anchors.get(target)?.has(fragment))
        problems.push(file + " → " + url);
    }
  }
  for (const file of docs)
    if (!linked.has(file)) problems.push("Unlisted " + file);
  for (const file of files) {
    if (!/\.(md|ts|tsx|mjs|sh|ya?ml|json|sql)$/i.test(file)) continue;
    const content = read(file);
    if (!content.includes(".md")) continue;
    for (const ref of content.matchAll(
      /(?:^|[^\w./-])(docs\/[\w./-]+\.md)\b/gm,
    )) {
      if (ref[1] && !files.has(ref[1]))
        problems.push(file + " unknown reference " + ref[1]);
    }
    for (const match of content.matchAll(
      /\bdocs[\\/](?:phase-[\w.-]+|account-access|member-publication|security-overview)\.md\b/g,
    ))
      problems.push(file + " stale " + match[0]);
  }
  assert.deepEqual(problems, []);
  console.log(
    "Documentation inventory",
    docs.length,
    "files",
    checked,
    "internal references",
  );
});
