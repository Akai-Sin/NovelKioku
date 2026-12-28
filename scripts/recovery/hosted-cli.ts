import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { capture, limit, restore } from "./hosted.ts";
import { query } from "./hosted-sql.ts";

function cli(args: string[]): unknown {
  return JSON.parse(
    execFileSync("supabase", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60000,
      maxBuffer: 4194304,
    }),
  );
}
function field(input: unknown, key: string): unknown {
  if (!input || typeof input !== "object" || !Object.hasOwn(input, key))
    throw Error();
  return Reflect.get(input, key);
}
function snapshot(remote: string) {
  const rows = field(
    cli(["db", "query", remote, "--read-only", query]),
    "rows",
  );
  if (!Array.isArray(rows) || rows.length !== 1) throw Error();
  const text = field(rows[0], "snapshot");
  if (typeof text !== "string") throw Error();
  return text;
}
function reader(ref: string, remote: string) {
  const all = cli(["projects", "api-keys", remote, "-o", "json"]);
  if (!Array.isArray(all)) throw Error();
  const credentials = all.filter((v) => field(v, "name") === "service_role");
  const key = field(credentials[0], "api_key");
  if (
    credentials.length !== 1 ||
    typeof key !== "string" ||
    !key.startsWith("eyJ")
  )
    throw Error();
  return async (id: string, size: number) => {
    const res = await fetch(
      "https://" +
        ref +
        ".supabase.co/storage/v1/object/authenticated/nk-editions/" +
        id,
      {
        headers: { apikey: key, Authorization: "Bearer " + key },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (res.status !== 200 || !res.body) throw Error();
    const stream = res.body.getReader();
    const bytes = Buffer.alloc(size);
    let offset = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (value.length + offset > size) {
        await stream.cancel();
        throw Error();
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw Error();
    return bytes;
  };
}
async function verify(file: string, pin: string) {
  const start = performance.now();
  if (statSync(file).size > limit || statSync(pin).size > 512) throw Error();
  const { created, objects } = await restore(
    readFileSync(file),
    readFileSync(pin, "utf8"),
  );
  console.log(
    "Restored in memory",
    objects.size,
    "objects",
    Math.round(performance.now() - start),
    "ms",
    created,
  );
}
let step = "arguments";
async function run() {
  const [mode, a, b] = process.argv.slice(2);
  if (!a || !b) throw Error();
  if (mode === "verify") return verify(a, b);
  if (mode !== "capture" && mode !== "daily") throw Error();
  const dest = realpathSync(a) + sep,
    custody = realpathSync(b) + sep;
  const repo = realpathSync(".") + sep;
  if (
    [dest, custody].some((p) =>
      p.toLowerCase().startsWith(repo.toLowerCase()),
    ) ||
    dest.toLowerCase().startsWith(custody.toLowerCase()) ||
    custody.toLowerCase().startsWith(dest.toLowerCase())
  )
    throw Error();
  step = "configuration";
  const config: unknown = JSON.parse(readFileSync(0, "utf8"));
  const ref = field(config, "ref");
  if (typeof ref !== "string" || !/^[a-z]{20}$/.test(ref)) throw Error();
  const remote = "--remote=" + ref;
  async function generate(remote: string, ref: string) {
    step = "database";
    const before = snapshot(remote);
    step = "storage authorization";
    const read = reader(ref, remote);
    step = "application integrity";
    const { id, archive, checkpoint } = await capture(
      before,
      config,
      async (id, size) => {
        step = "object read";
        const bytes = await read(id, size);
        step = "object integrity";
        return bytes;
      },
    );
    step = "consistency";
    if (snapshot(remote) !== before) throw Error();
    await restore(archive, checkpoint);
    return { id, archive, checkpoint };
  }
  if (mode === "daily") {
    const { daily, remote: connect, backupDay } = await import("./daily.ts");
    const store = connect(field(config, "r2"));
    try {
      await daily(
        backupDay(new Date()),
        a,
        b,
        store,
        () => generate(remote, ref),
        (name) => {
          step = name;
        },
      );
    } finally {
      store.close();
    }
    return;
  }
  const { id, archive, checkpoint } = await generate(remote, ref);
  const pin = join(custody, id + ".key"),
    file = join(dest, id + ".nkb");
  step = "custody";
  writeFileSync(pin, checkpoint, { flag: "wx", mode: 0o600, flush: true });
  if (readFileSync(pin, "utf8") !== checkpoint) throw Error();
  step = "archive";
  writeFileSync(file, archive, { flag: "wx", mode: 0o600, flush: true });
  step = "readback";
  await verify(file, pin);
  console.log("Verified generation", id);
}
run().catch(() => {
  console.error("Recovery stopped at", step);
  process.exitCode = 1;
});
