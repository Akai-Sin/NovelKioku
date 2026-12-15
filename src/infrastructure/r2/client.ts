import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { addAbortSignal, Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import type { ChapterContentPort } from "../../modules/storage/contracts.ts";
import { isRevisionId, MAX_CHAPTER_BYTES } from "../../modules/storage/revision-validation.ts";

interface PrivateBucket {
  readonly accountId: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

interface Usage {
  putAttempts: number;
  getAttempts: number;
  offeredBytes: number;
  receivedBytes: number;
  preconditions: number;
}

type Failure = "CONTENT_READ_LIMIT" | "CONTENT_READ_TRUNCATED" | "OBJECT_EXISTS" |
  "R2_DENIED" | "R2_CONFIGURATION" | "R2_UNAVAILABLE" | "R2_INVALID_RESPONSE" |
  "R2_TIMEOUT" | "R2_CANCELLED" | "R2_BUSY" | "R2_UNVERIFIED";

class StorageError extends Error {
  constructor(code: Failure) { super(code); }
}

const concurrency = 4;
const attempts = 3;
const maxControlBytes = 16 * 1024;

// Bound even SDK-deserialized error XML. Bind abort to the actual socket stream
// because send() can resolve as soon as GetObject headers arrive.
class PrivateHandler extends NodeHttpHandler {
  override async handle(...args: Parameters<NodeHttpHandler["handle"]>) {
    const signal = args[1]?.abortSignal;
    if (!(signal instanceof AbortSignal)) throw new StorageError("R2_CONFIGURATION");
    const result = await super.handle(...args);
    const { response } = result;
    const body: unknown = response.body;
    if (!(body instanceof Readable)) throw new StorageError("R2_INVALID_RESPONSE");
    addAbortSignal(signal, body);
    if (args[0].method === "GET" && response.statusCode === 200) return result;
    const chunks: Buffer[] = [];
    let length = 0;
    try {
      for await (const chunk of body) {
        if (!Buffer.isBuffer(chunk) || chunk.length > maxControlBytes - length) {
          throw new StorageError("R2_INVALID_RESPONSE");
        }
        length += chunk.length;
        chunks.push(chunk);
      }
    } finally {
      body.destroy();
    }
    if (args[0].method === "GET" && response.statusCode < 300) throw new StorageError("R2_INVALID_RESPONSE");
    response.body = Readable.from(chunks);
    return result;
  }
}

function checkKey(key: string) {
  if (typeof key !== "string" || key.length !== 46 || !key.startsWith("revisions/") ||
      !isRevisionId(key.slice(10))) throw new Error("INVALID_OBJECT_KEY");
}

function checkEnvelopeKey(key:string) {
  if (typeof key==="string" && key.length===43 && key.startsWith("drafts/") && isRevisionId(key.slice(7))) return;
  checkKey(key);
}

function status(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("$metadata" in error)) return;
  const meta = error.$metadata;
  if (meta && typeof meta === "object" && "httpStatusCode" in meta &&
      typeof meta.httpStatusCode === "number") return meta.httpStatusCode;
  return undefined;
}

function transient(error: unknown): boolean {
  const http = status(error);
  if (http !== undefined) return [408, 429, 500, 502, 503, 504].includes(http);
  return error instanceof Error && (error.name === "TimeoutError" ||
    ("code" in error && ["ECONNRESET", "EPIPE", "ETIMEDOUT", "EAI_AGAIN", "ECONNREFUSED",
      "ERR_STREAM_PREMATURE_CLOSE"].includes(String(error.code))));
}

function checkAbort(signal: AbortSignal, caller?: AbortSignal) {
  if (signal.aborted) throw new StorageError(caller?.aborted ? "R2_CANCELLED" : "R2_TIMEOUT");
}

async function retry<T>(total: AbortSignal, caller: AbortSignal | undefined, attemptMs: number,
  action: (signal: AbortSignal) => Promise<T>): Promise<T> {
  for (let index = 0; ; index++) {
    checkAbort(total, caller);
    const signal = AbortSignal.any([total, AbortSignal.timeout(attemptMs)]);
    try {
      const result = await action(signal);
      checkAbort(signal, caller);
      return result;
    } catch (error) {
      checkAbort(total, caller);
      if (error instanceof StorageError) throw error;
      const http = status(error);
      if (http === 401 || http === 403) throw new StorageError("R2_DENIED");
      if (http === 404) throw new StorageError("R2_CONFIGURATION");
      if (index + 1 >= attempts || (!signal.aborted && !transient(error))) {
        throw new StorageError(signal.aborted ? "R2_TIMEOUT" : "R2_UNAVAILABLE");
      }
      await delay(50 * 2 ** index, undefined, { signal: total }).catch(() => checkAbort(total, caller));
    }
  }
}

class PrivateContent implements ChapterContentPort {
  readonly #client: S3Client;
  readonly #bucket: string;
  readonly #attemptMs: number;
  readonly #totalMs: number;
  readonly #closed = new AbortController();
  readonly #usage: Usage = { putAttempts: 0, getAttempts: 0, offeredBytes: 0, receivedBytes: 0, preconditions: 0 };
  #active = 0;

  constructor(config: PrivateBucket, attemptMs: number, totalMs: number) {
    const { accountId, bucket, accessKeyId, secretAccessKey } = config;
    if (![accountId, bucket, accessKeyId, secretAccessKey].every(value => typeof value === "string") ||
        !/^[a-f0-9]{32}$/.test(accountId) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
        !/^[A-Za-z0-9]{16,128}$/.test(accessKeyId) || !/^[!-~]{32,256}$/.test(secretAccessKey) ||
        !Number.isSafeInteger(attemptMs) || !Number.isSafeInteger(totalMs) ||
        attemptMs < 1 || totalMs < attemptMs || totalMs > 30000) throw new StorageError("R2_CONFIGURATION");
    this.#bucket = bucket;
    this.#attemptMs = attemptMs;
    this.#totalMs = totalMs;
    this.#client = new S3Client({
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
      region: "auto", forcePathStyle: true, followRegionRedirects: false,
      maxAttempts: 1, requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
      requestHandler: new PrivateHandler({ httpsAgent: { maxSockets: concurrency } }),
    });
  }

  usage(): Readonly<Usage> { return { ...this.#usage }; }
  close() { this.#closed.abort(); this.#client.destroy(); }

  async #run<T>(caller: AbortSignal | undefined, work: (total: AbortSignal) => Promise<T>) {
    if (this.#closed.signal.aborted || caller?.aborted) throw new StorageError("R2_CANCELLED");
    if (this.#active >= concurrency) throw new StorageError("R2_BUSY");
    const total = AbortSignal.any([this.#closed.signal, AbortSignal.timeout(this.#totalMs), ...(caller ? [caller] : [])]);
    this.#active++;
    try {
      return await work(total);
    } catch (error) {
      if (this.#closed.signal.aborted) throw new StorageError("R2_CANCELLED");
      throw error;
    } finally {
      this.#active--;
    }
  }

  async #read(key: string, limit: number, total: AbortSignal, caller?: AbortSignal) {
    return retry(total, caller, this.#attemptMs, async signal => {
      this.#usage.getAttempts++;
      try {
        const response = await this.#client.send(new GetObjectCommand({ Bucket: this.#bucket, Key: key }),
          { abortSignal: signal });
        const body = response.Body;
        if (!(body instanceof Readable)) throw new StorageError("R2_INVALID_RESPONSE");
        const result = new Uint8Array(limit);
        let offset = 0;
        try {
          for await (const chunk of body) {
            if (!(chunk instanceof Uint8Array)) throw new StorageError("R2_INVALID_RESPONSE");
            this.#usage.receivedBytes += chunk.byteLength;
            if (chunk.byteLength > limit - offset) throw new StorageError("CONTENT_READ_LIMIT");
            result.set(chunk, offset);
            offset += chunk.byteLength;
          }
          if (offset !== limit) throw new StorageError("CONTENT_READ_TRUNCATED");
          return result;
        } finally {
          body.destroy();
        }
      } catch (error) {
        if (error instanceof NoSuchKey && status(error) === 404) return null;
        throw error;
      }
    });
  }

  async get(key: string, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array | null> {
    checkKey(key);
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > MAX_CHAPTER_BYTES) {
      throw new Error("INVALID_CONTENT_READ_LIMIT");
    }
    return this.#run(signal, total => this.#read(key, maxBytes, total, signal));
  }

  async putImmutable(key: string, bytes: Uint8Array, caller?: AbortSignal): Promise<void> {
    checkKey(key);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_CHAPTER_BYTES) throw new Error("CONTENT_TOO_LARGE");
    return this.#write(key, bytes, false, caller).then(() => undefined);
  }

  async getEnvelope(key: string, length: number) {
    checkEnvelopeKey(key);
    if (!Number.isInteger(length) || length < 82 || length > MAX_CHAPTER_BYTES + 82)
      throw new Error("INVALID_CONTENT_READ_LIMIT");
    return this.#run(undefined, total => this.#read(key, length, total));
  }

  async eraseRevision(key: string) {
    checkKey(key);
    return this.#run(undefined, async total => {
      await retry(total, undefined, this.#attemptMs, async signal => {
        const result = await this.#client.send(new DeleteObjectCommand({
          Bucket: this.#bucket, Key: key,
        }), { abortSignal: signal });
        if (result.$metadata.httpStatusCode !== 204) throw new StorageError("R2_UNVERIFIED");
      });
      if (await this.#read(key, 0, total) !== null) throw new StorageError("R2_UNVERIFIED");
    });
  }

  async createEnvelope(key: string, bytes: Uint8Array) {
    checkEnvelopeKey(key);
    if (!(bytes instanceof Uint8Array) || bytes.length < 82 || bytes.length > MAX_CHAPTER_BYTES + 82)
      throw new Error("INVALID_ENVELOPE");
    return this.#write(key, bytes, true);
  }

  async #write(key: string, bytes: Uint8Array, encrypted: boolean, caller?: AbortSignal) {
    return this.#run(caller, async total => {
      const snapshot = Buffer.from(bytes);
      const created = await retry(total, caller, this.#attemptMs, async signal => {
        this.#usage.putAttempts++;
        this.#usage.offeredBytes += snapshot.length;
        try {
          const response = await this.#client.send(new PutObjectCommand({
            Bucket: this.#bucket, Key: key, Body: snapshot, IfNoneMatch: "*",
            ContentLength: snapshot.length, ContentType: "application/octet-stream", CacheControl: "private, no-store",
          }), { abortSignal: signal });
          if (response.$metadata.httpStatusCode !== 200) throw new StorageError("R2_INVALID_RESPONSE");
          return true;
        } catch (error) {
          if (status(error) !== 412 || (encrypted && (!(error instanceof Error) || error.name !== "PreconditionFailed"))) throw error;
          this.#usage.preconditions++;
          return false;
        }
      });
      if (encrypted) return created ? "created" : "exists";
      if (created) return undefined;
      try {
        const existing = await this.#read(key, snapshot.length, total, caller);
        if (!existing) throw new StorageError("R2_UNVERIFIED");
        if (!snapshot.equals(existing)) throw new StorageError("OBJECT_EXISTS");
        return undefined;
      } catch (error) {
        if (error instanceof StorageError && ["CONTENT_READ_LIMIT", "CONTENT_READ_TRUNCATED"].includes(error.message)) {
          throw new StorageError("OBJECT_EXISTS");
        }
        throw error;
      }
    });
  }
}

// Create once per trusted server composition. No caller-supplied endpoint, credential chain or fallback.
export function createR2Content(config: PrivateBucket, attemptMs = 4000, totalMs = 10000) {
  return new PrivateContent(config, attemptMs, totalMs);
}
