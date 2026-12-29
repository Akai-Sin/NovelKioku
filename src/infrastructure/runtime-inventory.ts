import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function activeProbe(
  config: string | undefined,
  header: string | null,
  now: number,
) {
  const match = /^(\d{13})\.([a-f0-9]{32})$/.exec(config ?? "");
  if (!match || header !== match[2]) return false;
  const remaining = Number(match[1]) - now;
  return remaining > 0 && remaining <= 3600000;
}

// Measure only the physical dependency tree, without resolving or loading packages.
export function inspectModules(root: string) {
  const packages = new Set<string>();
  const native: [string, string][] = [];
  const folders = [join(root, "node_modules")];
  let links = 0,
    files = 0,
    bytes = 0,
    entries = 0;
  for (const folder of folders) {
    if (lstatSync(folder).isSymbolicLink()) throw Error();
    for (const item of readdirSync(/* turbopackIgnore: true */ folder, {
      withFileTypes: true,
    })) {
      if (++entries > 50000) throw Error();
      const path = join(folder, item.name);
      if (item.isSymbolicLink()) {
        links++;
        continue;
      }
      if (item.isDirectory()) {
        folders.push(path);
        continue;
      }
      if (!item.isFile()) continue;
      files++;
      const manifest = item.name === "package.json";
      if (
        !manifest &&
        !/^[\w.+-]+\.(?:node|dll|dylib|so(?:\.\d+)*)$/i.test(item.name)
      )
        continue;
      const size = lstatSync(path).size;
      bytes += size;
      if (bytes > 96 * 1024 * 1024 || (manifest && size > 1024 * 1024))
        throw Error();
      const data = readFileSync(/* turbopackIgnore: true */ path);
      if (manifest) {
        const value: unknown = JSON.parse(data.toString("utf8"));
        if (
          value &&
          typeof value === "object" &&
          "name" in value &&
          "version" in value &&
          typeof value.name === "string" &&
          /^(?:@[\w.-]+\/)?[\w.-]+$/.test(value.name) &&
          typeof value.version === "string" &&
          /^[\w.+-]+$/.test(value.version)
        )
          packages.add(value.name + "@" + value.version);
      } else {
        native.push([
          item.name,
          createHash("sha256").update(data).digest("hex"),
        ]);
      }
    }
  }
  return {
    files,
    links,
    packages: [...packages].sort(),
    native: native.sort(),
  };
}

let sampled = false;
export function probeRuntime(
  scope: "proxy" | "api" | "page",
  headers: Pick<Headers, "get">,
) {
  if (
    sampled ||
    process.env.VERCEL !== "1" ||
    !activeProbe(
      process.env.NK_RUNTIME_PROBE,
      headers.get("x-nk-probe"),
      Date.now(),
    )
  )
    return;
  sampled = true;
  try {
    const result = inspectModules(process.cwd());
    const digest = createHash("sha256")
      .update(JSON.stringify(result))
      .digest("hex");
    const { packages, native, files, links } = result;
    console.info(
      "NK_RUNTIME " +
        JSON.stringify({
          scope,
          files,
          links,
          digest,
          count: packages.length,
          native,
        }),
    );
    for (let i = 0; i < packages.length; i += 15)
      console.info(
        "NK_MODULES " +
          JSON.stringify({ scope, i, packages: packages.slice(i, i + 15) }),
      );
  } catch {
    console.info("NK_RUNTIME " + JSON.stringify({ scope, incomplete: true }));
  }
}
