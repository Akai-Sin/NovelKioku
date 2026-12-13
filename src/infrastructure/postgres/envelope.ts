import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { isRevisionId, MAX_CHAPTER_BYTES } from "../../modules/storage/revision-validation.ts";

const { subtle } = globalThis.crypto;
export const overhead = 82;
type Ring = { active: number; keys: readonly { id: number; raw: Uint8Array }[] };
export type Configuration = { wrapping: Ring; fingerprints: Ring };
export type Scope = { owner: string; chapter: string; revision: string; object: string };
export const version = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 0xffffffff;
export const digest = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
export function equal(left: string, right: string) {
  return /^[a-f0-9]{64}$/.test(left) && /^[a-f0-9]{64}$/.test(right) &&
    timingSafeEqual(Buffer.from(left), Buffer.from(right));
}
function uuid(value: string) {
  if (!isRevisionId(value)) throw new Error("INVALID_SCOPE");
  return Buffer.from(value.replaceAll("-", ""), "hex");
}
function numberBytes(value: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}
export function encode(text: string) {
  if (typeof text !== "string" || text.length > MAX_CHAPTER_BYTES ||
      !text.isWellFormed() || Buffer.byteLength(text) > MAX_CHAPTER_BYTES) throw new Error("INVALID_TEXT");
  return Buffer.from(text);
}
export type DraftIntent = {
  owner_id:string; chapter_id:string; draft_id:string; request_id:string;
  base:string|null; expected:number; kek:number; mac:number;
};
type EnvelopeScope = Scope | (DraftIntent & {object_id:string});
function draftContext(d:DraftIntent) {
  if (!Number.isInteger(d.expected) || d.expected<0 || d.expected>2147483647 ||
    !version(d.kek) || !version(d.mac)) throw new Error("INVALID_SCOPE");
  return Buffer.concat([uuid(d.owner_id),uuid(d.chapter_id),uuid(d.draft_id),uuid(d.request_id),
    d.base===null?Buffer.alloc(16):uuid(d.base),numberBytes(d.expected),numberBytes(d.kek),numberBytes(d.mac)]);
}
function prefix(scope:EnvelopeScope) {
  return Buffer.from("draft_id" in scope?"NKDE\x01\x01":"NKCE\x01\x01");
}
function aad(scope: EnvelopeScope, header: Buffer) {
  if ("draft_id" in scope) return Buffer.concat([Buffer.from("NKDE/v1/draft-utf8\0"),
    draftContext(scope),uuid(scope.object_id),header]);
  return Buffer.concat([Buffer.from("NKCE/v1/chapter-utf8\0"), uuid(scope.owner), uuid(scope.chapter),
    uuid(scope.revision), uuid(scope.object), header]);
}
export function keyring(config: Configuration) {
  const used = new Set<string>();
  function load(ring: Ring, wrap: boolean) {
    const keys = new Map<number, Promise<CryptoKey>>();
    if (!ring || !Array.isArray(ring.keys)) throw new Error("KEY_CONFIG");
    for (const { id, raw } of ring.keys) {
      if (!version(id) || keys.has(id) || !(raw instanceof Uint8Array) || raw.length !== 32 ||
          used.has(digest(raw))) throw new Error("KEY_CONFIG");
      used.add(digest(raw));
      keys.set(id, subtle.importKey("raw", new Uint8Array(raw),
        wrap ? "AES-KW" : { name: "HMAC", hash: "SHA-256" }, false, wrap ? ["wrapKey", "unwrapKey"] : ["sign"]));
    }
    const active = ring.active;
    if (!keys.has(active)) throw new Error("KEY_CONFIG");
    return { active, get(id: number) {
      const key = keys.get(id);
      if (!key) throw new Error("KEY_UNAVAILABLE");
      return key;
    } };
  }
  if (!config) throw new Error("KEY_CONFIG");
  const wrapping = load(config.wrapping, true);
  const fingerprints = load(config.fingerprints, false);
  return {
    requireKeys(kek:number,mac:number) { wrapping.get(kek); fingerprints.get(mac); },
    kek: wrapping.active, mac: fingerprints.active,
    async fingerprint(id: number, owner: string, chapter: string, request: string, base: string | null, text: string) {
      if (typeof request !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(request)) throw new Error("INVALID_REQUEST_ID");
      const parts = [uuid(owner), uuid(chapter), Buffer.from(request), base === null ? Buffer.alloc(0) : uuid(base),
        Buffer.from("NKCE1-UTF8"), encode(text)];
      const data = Buffer.concat([Buffer.from("NKFP/v1\0"), ...parts.flatMap(p => [numberBytes(p.length), p])]);
      return Buffer.from(await subtle.sign("HMAC", await fingerprints.get(id), data)).toString("hex");
    },
    async draftProof(d:DraftIntent,text:string) {
      const data=Buffer.concat([Buffer.from("NKDF/v1\0"),draftContext(d),encode(text)]);
      return Buffer.from(await subtle.sign("HMAC",await fingerprints.get(d.mac),data)).toString("hex");
    },
    async seal(id: number, scope: EnvelopeScope, text: string) {
      const bytes = encode(text);
      const key = wrapping.get(id);
      const magic = prefix(scope);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const context = { ...scope };
      const dek = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
      const wrapped = await subtle.wrapKey("raw", dek, await key, "AES-KW");
      const header = Buffer.concat([magic, numberBytes(id), numberBytes(bytes.length), iv, Buffer.from(wrapped)]);
      const body = await subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128,
        additionalData: aad(context, header) }, dek, bytes);
      return Buffer.concat([header, Buffer.from(body)]);
    },
    async open(id: number, scope: EnvelopeScope, source: Uint8Array, length: number, expected: string) {
      if (!version(id) || !(source instanceof Uint8Array) || source.length !== length ||
          length < overhead || length > MAX_CHAPTER_BYTES + overhead) throw new Error("INVALID_ENVELOPE");
      const bytes = Buffer.from(source);
      if (!equal(digest(bytes), expected) || !bytes.subarray(0, 6).equals(prefix(scope)) ||
          bytes.readUInt32BE(6) !== id || bytes.readUInt32BE(10) !== length - overhead) throw new Error("INVALID_ENVELOPE");
      const additionalData = aad(scope, bytes.subarray(0, 66));
      const key = await wrapping.get(id);
      try {
        const dek = await subtle.unwrapKey("raw", bytes.subarray(26, 66), key, "AES-KW",
          "AES-GCM", false, ["decrypt"]);
        const plain = await subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(14, 26),
          tagLength: 128, additionalData }, dek, bytes.subarray(66));
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(plain);
      } catch {
        throw new Error("INVALID_ENVELOPE");
      }
    },
  };
}
