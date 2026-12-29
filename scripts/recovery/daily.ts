import { Buffer } from "node:buffer";
import {
  S3Client,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

import type { Ownership } from "./ownership.ts";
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
export function remote(input: unknown, ledger: Ownership) {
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
  async function identify(Key: string, nonce?: string) {
    const head = await client.send(
      new HeadObjectCommand({ Bucket, Key }),
      options(),
    );
    if (
      !head.ETag ||
      !head.LastModified ||
      (nonce && head.Metadata?.origin !== nonce)
    )
      throw Error();
    return [
      head.ETag,
      head.LastModified.toISOString(),
      head.Metadata?.origin ?? "",
    ].join(":");
  }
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
      const items = [];
      for (const o of page.Contents ?? []) {
        if (
          o.Key &&
          ledger.known(o.Key) &&
          ledger.matches(o.Key, await identify(o.Key))
        )
          items.push({ key: o.Key, size: o.Size ?? -1 });
      }
      return items;
    },
    async remove(Key: string) {
      if (!/^daily\/\d{4}-\d{2}-\d{2}\.nkb$/.test(Key)) throw Error();
      if (!ledger.matches(Key, await identify(Key))) throw Error();
      await client.send(new DeleteObjectCommand({ Bucket, Key }), options());
    },
    async create(Key: string, Body: Buffer) {
      if (ledger.known(Key)) throw Error();
      const nonce = crypto.randomUUID();
      await client.send(
        new PutObjectCommand({
          Metadata: { origin: nonce },
          Bucket,
          Key,
          Body,
          IfNoneMatch: "*",
          ContentType: "application/octet-stream",
          StorageClass: "STANDARD",
        }),
        options(),
      );
      await ledger.enroll(Key, await identify(Key, nonce));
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
