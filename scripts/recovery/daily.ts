import {
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
  statfsSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { limit, restore } from "./hosted.ts";

const cap = 1024 ** 3;
export function backupDay(now: Date) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
export function budget(sizes: number[], additional: number) {
  let total = additional;
  for (const n of [...sizes, additional]) {
    if (!Number.isSafeInteger(n) || n < 0) throw Error();
  }
  for (const n of sizes) total += n;
  if (total > cap) throw Error();
}
export function remote(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("accountId" in input) ||
    !("accessKeyId" in input) ||
    !("secretAccessKey" in input)
  )
    throw Error();
  const { accountId, accessKeyId, secretAccessKey } = input;
  if (
    typeof accountId !== "string" ||
    !/^[a-f0-9]{32}$/.test(accountId) ||
    typeof accessKeyId !== "string" ||
    !/^[a-f0-9]{32}$/.test(accessKeyId) ||
    typeof secretAccessKey !== "string" ||
    !/^[a-f0-9]{64}$/.test(secretAccessKey)
  )
    throw Error();
  const client = new S3Client({
    endpoint: "https://" + accountId + ".r2.cloudflarestorage.com",
    region: "auto",
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    followRegionRedirects: false,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = "novelkioku-backups";
  const options = () => ({ abortSignal: AbortSignal.timeout(45000) });
  return {
    close: () => client.destroy(),
    async list() {
      const page = await client.send(
        new ListObjectsV2Command({ Bucket, Prefix: "daily/", MaxKeys: 1000 }),
        options(),
      );
      if (
        page.IsTruncated !== false ||
        page.KeyCount !== (page.Contents ?? []).length
      )
        throw Error();
      return (page.Contents ?? []).map((o) => ({
        key: o.Key ?? "",
        size: o.Size ?? -1,
      }));
    },
    async create(Key: string, Body: Buffer) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body,
          IfNoneMatch: "*",
          ContentType: "application/octet-stream",
          StorageClass: "STANDARD",
        }),
        options(),
      );
    },
    async read(Key: string, size: number): Promise<Buffer> {
      const response = await client.send(
        new GetObjectCommand({ Bucket, Key }),
        options(),
      );
      if (!response.Body || response.ContentLength !== size) throw Error();
      return Buffer.from(await response.Body.transformToByteArray());
    },
  };
}
type Generation = { archive: Buffer; checkpoint: string };
const exclusive = { flag: "wx", mode: 0o600, flush: true };
function bounded(path: string, max: number) {
  if (statSync(path).size > max) throw Error();
  return readFileSync(path);
}
export async function daily(
  day: string,
  dest: string,
  custody: string,
  store: ReturnType<typeof remote>,
  generate: () => Promise<Generation>,
  phase: (name: string) => void,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error();
  const name = "daily-" + day;
  const marker = join(custody, name + ".ok");
  if (existsSync(marker)) return;
  const file = join(dest, name + ".nkb"),
    pin = join(custody, name + ".key");
  const key = "daily/" + day + ".nkb";
  phase("reservation");
  let attempt = 1;
  while (attempt <= 3 && existsSync(join(custody, name + "." + attempt)))
    attempt++;
  if (attempt > 3) throw Error();
  writeFileSync(join(custody, name + "." + attempt), "reserved", exclusive);
  phase("inventory");
  const items = await store.list();
  const found = items.some((i) => i.key === key);
  const present = existsSync(file);
  if (present !== existsSync(pin) || (!present && found)) throw Error();
  const sizes = items.map((i) => i.size);
  const files = readdirSync(dest).filter((n) =>
    /^daily-\d{4}-\d{2}-\d{2}\.nkb$/.test(n),
  );
  const local = files.map((n) => statSync(join(dest, n)).size);
  budget(local, 0);
  budget(sizes, 0);
  if (!present) {
    const fs = statfsSync(dest);
    if (fs.bavail * fs.bsize < cap + limit) throw Error();
    phase("capture");
    const { archive, checkpoint } = await generate();
    if (archive.length > limit) throw Error();
    budget(local, archive.length);
    budget(sizes, archive.length);
    await restore(archive, checkpoint);
    phase("write");
    writeFileSync(pin, checkpoint, exclusive);
    writeFileSync(file, archive, exclusive);
  }
  phase("drive-readback");
  const bytes = bounded(file, limit),
    checkpoint = bounded(pin, 512).toString("utf8");
  const restored = await restore(bytes, checkpoint);
  if (backupDay(new Date(restored.created)) !== day) throw Error();
  if (!found) {
    budget(sizes, bytes.length);
    phase("r2-create");
    await store.create(key, bytes);
  }
  phase("r2-readback");
  const copy = await store.read(key, bytes.length);
  if (!copy.equals(bytes)) throw Error();
  await restore(copy, checkpoint);
  writeFileSync(marker, new Date().toISOString(), exclusive);
}
