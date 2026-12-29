import { createHash } from "node:crypto";
import { globSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

function valid(value: unknown): asserts value {
  if (!value) throw new Error("Invalid build inventory input");
}
function json(file: string): Record<string, unknown> {
  const data: unknown = JSON.parse(readFileSync(file, "utf8"));
  valid(data && typeof data === "object" && !Array.isArray(data));
  return Object.fromEntries(Object.entries(data));
}
const sha = (bytes: Buffer | string) =>
  createHash("sha256").update(bytes).digest("hex");
const packageName = /^(?:@[\w.-]+\/)?[\w.-]+$/;
export function inventory(root: string) {
  const deps = resolve(realpathSync(root), "node_modules") + sep;
  const packages = new Map<
    string,
    {
      name: string;
      version: string;
      license: string;
      direct: boolean;
      traced: boolean;
    }
  >();
  const native = new Map<
    string,
    { package: string; file: string; sha256: string }
  >();
  const seen = new Map<string, string>();
  function inside(path: string) {
    const real = realpathSync(path);
    valid(real.startsWith(deps));
    return real;
  }
  function add(folder: string, direct: boolean) {
    const previous = seen.get(folder);
    if (previous) return previous;
    const { name, version, license } = json(
      inside(join(folder, "package.json")),
    );
    valid(
      typeof name === "string" &&
        packageName.test(name) &&
        typeof version === "string" &&
        /^[\w.+-]+$/.test(version) &&
        typeof license === "string" &&
        /^[\w .()+-]+$/.test(license),
    );
    const id = name + "@" + version;
    const entry = packages.get(id) ?? {
      name,
      version,
      license,
      direct: false,
      traced: false,
    };
    valid(entry.license === license);
    if (direct) entry.direct = true;
    else entry.traced = true;
    packages.set(id, entry);
    if (!direct) seen.set(folder, id);
    return id;
  }
  const { dependencies } = json(join(root, "package.json"));
  valid(
    dependencies &&
      typeof dependencies === "object" &&
      !Array.isArray(dependencies),
  );
  for (const name of Object.keys(dependencies)) {
    valid(packageName.test(name));
    add(join(deps, name), true);
  }
  const traces = globSync([".next/*.nft.json", ".next/server/**/*.nft.json"], {
    cwd: root,
  }).sort();
  valid(traces.length);
  for (const trace of traces) {
    const manifest = resolve(root, trace);
    const { files } = json(manifest);
    valid(Array.isArray(files));
    for (const value of files) {
      valid(typeof value === "string");
      const path = resolve(dirname(manifest), value);
      if (!path.startsWith(deps)) continue;
      const marker = sep + "node_modules" + sep;
      const prefix = path.lastIndexOf(marker) + marker.length;
      const parts = path.slice(prefix).split(sep);
      const folder = parts
        .slice(0, parts[0]?.startsWith("@") ? 2 : 1)
        .join(sep);
      const id = add(path.slice(0, prefix) + folder, false);
      if (!/\.(?:node|dll|dylib|so(?:\.\d+)*)$/i.test(path) || native.has(path))
        continue;
      const file = basename(path);
      valid(/^[\w.+-]+$/.test(file));
      native.set(path, {
        package: id,
        file,
        sha256: sha(readFileSync(inside(path))),
      });
    }
  }
  return {
    platform: process.platform,
    arch: process.arch,
    traces: traces.length,
    packages: [...packages.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, entry]) => entry),
    native: [...native.values()].sort((a, b) => a.file.localeCompare(b.file)),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { packages, native, ...summary } = inventory(process.cwd());
  const body = JSON.stringify({ ...summary, packages, native });
  writeFileSync(".next/library-inventory.json", body);
  for (const item of packages) console.log("NK_PACKAGE", JSON.stringify(item));
  for (const item of native) console.log("NK_NATIVE", JSON.stringify(item));
  console.log(
    "NK_INVENTORY",
    JSON.stringify({
      ...summary,
      packages: packages.length,
      native: native.length,
      sha256: sha(body),
    }),
  );
}
