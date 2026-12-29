import { Buffer } from "node:buffer";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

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
