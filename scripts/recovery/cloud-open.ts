import { readFileSync, statSync } from "node:fs";
import { application, recover } from "./hosted.ts";
import { requireValid, record } from "./hosted-schema.ts";
import { maximum } from "./cloud-seal.ts";

export async function openCloud(file: Buffer, day: string, privateKey: string) {
  const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
  const key = await crypto.subtle.importKey(
    "pkcs8",
    new Uint8Array(Buffer.from(privateKey, "base64")),
    rsa,
    false,
    ["decrypt"],
  );
  async function open(data: Buffer, context: string): Promise<unknown> {
    requireValid(
      data.length <= maximum && data.subarray(0, 8).toString() === "NKCLOUD1",
    );
    const raw = await crypto.subtle.decrypt(
      rsa,
      key,
      new Uint8Array(data.subarray(8, 392)),
    );
    const session = await crypto.subtle.importKey(
      "raw",
      raw,
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(data.subarray(392, 404)),
        additionalData: new Uint8Array(
          Buffer.concat([data.subarray(0, 404), Buffer.from(context)]),
        ),
      },
      session,
      new Uint8Array(data.subarray(404)),
    );
    return JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(plain));
  }
  requireValid(file.length <= maximum);
  const value = await open(file.subarray(32), day);
  record(value);
  const { keyBox, snapshot, data } = value;
  requireValid(
    day === value.day &&
      typeof snapshot === "string" &&
      typeof keyBox === "string",
  );
  record(data);
  const keys = application(
    await open(Buffer.from(keyBox, "base64"), "application"),
  );
  const restored = await recover(snapshot, keys, async (id) => {
    const b = data[id];
    requireValid(typeof b === "string");
    return Buffer.from(b, "base64");
  });
  requireValid(restored.objects.size === Object.keys(data).length);
  return { ...restored, snapshot, keys };
}

async function run() {
  const [file, date, path] = process.argv.slice(2);
  if (
    !file ||
    !date ||
    !path ||
    statSync(file).size > maximum ||
    statSync(path).size > 5000
  )
    throw Error();
  const stage = await openCloud(
    readFileSync(file),
    date,
    readFileSync(path, "utf8").trim(),
  );
  console.log("Restored in memory", stage.objects.size, "objects");
}
if (process.argv[1]?.endsWith("cloud-open.ts"))
  run().catch(() => {
    console.error("Restore failed");
    process.exitCode = 1;
  });
