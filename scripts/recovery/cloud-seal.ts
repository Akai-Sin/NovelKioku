import { archiveBytes, editionBytes } from "./limits.ts";
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { requireValid, metadata } from "./hosted-schema.ts";

export const maximum = archiveBytes;
const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
export const hash = (b: Uint8Array) =>
  createHash("sha256").update(b).digest("hex");

export async function seal(
  publicKey: string,
  context: string,
  payload: string,
) {
  const key = await crypto.subtle.importKey(
    "spki",
    new Uint8Array(Buffer.from(publicKey, "base64")),
    rsa,
    false,
    ["encrypt"],
  );
  const raw = new Uint8Array(randomBytes(32)),
    iv = new Uint8Array(randomBytes(12));
  const session = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
  ]);
  const wrapped = await crypto.subtle.encrypt(rsa, key, raw);
  requireValid(wrapped.byteLength === 384);
  const header = Buffer.concat([
    Buffer.from("NKCLOUD1"),
    Buffer.from(wrapped),
    iv,
  ]);
  const body = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: new Uint8Array(
        Buffer.concat([header, Buffer.from(context)]),
      ),
    },
    session,
    new TextEncoder().encode(payload),
  );
  const result = Buffer.concat([header, Buffer.from(body)]);
  requireValid(result.length + 32 <= maximum);
  return result;
}

export async function cloudCapture(
  day: string,
  publicKey: string,
  keyBox: string,
  project: () => Promise<string>,
  read: (id: string, bytes: number) => Promise<Buffer>,
) {
  const snapshot = await project();
  const rows = metadata(snapshot);
  const data: Record<string, string> = {};
  let total = 0;
  for (const story of rows.stories) {
    requireValid(
      !story.erasing &&
        story.head &&
        rows.editions.some(
          (e) =>
            e.version === story.head &&
            e.story === story.id &&
            e.author === story.author,
        ),
    );
  }
  const pending = new Map<string, { size: number; checksum: string }>();
  for (const {
    object_id: id,
    bytes,
    checksum,
    author,
    story,
  } of rows.editions) {
    requireValid(
      typeof id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
          id,
        ) &&
        !pending.has(id) &&
        rows.stories.some((s) => s.author === author && s.id === story),
    );
    requireValid(
      typeof bytes === "number" &&
        Number.isSafeInteger(bytes) &&
        bytes > 82 &&
        bytes <= 262226 &&
        typeof checksum === "string",
    );
    total += bytes;
    requireValid(total <= editionBytes);
    pending.set(id, { size: bytes, checksum });
  }
  // Validate the full budget before I/O. Bound concurrent object buffers.
  const entries = [...pending];
  for (let i = 0; i < entries.length; i += 4) {
    const batch = await Promise.all(
      entries.slice(i, i + 4).map(async ([id, { size, checksum }]) => {
        const b = await read(id, size);
        requireValid(b.length === size && hash(b) === checksum);
        return [id, b.toString("base64")] as const;
      }),
    );
    for (const [id, encoded] of batch) data[id] = encoded;
  }
  requireValid((await project()) === snapshot);
  return seal(publicKey, day, JSON.stringify({ day, keyBox, snapshot, data }));
}
