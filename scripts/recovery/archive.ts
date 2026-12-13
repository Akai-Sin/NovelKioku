import { byteOffsetToUtf16 } from "../../src/modules/reader/contracts.ts";
import { randomBytes } from "node:crypto";
import { digest, equal, keyring, version, type Configuration } from "../../src/infrastructure/postgres/envelope.ts";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";
import { check, fields, hash, validate, type Catalog } from "./catalog.ts";

export type Ticket = { owner: string; library: string; generation: number; backup: string };
export type Artifacts = { manifest: Buffer; packet: Buffer };
export const limits = { packet: 16384, manifest: 12 * 1024 * 1024 };
export function canonical(value: unknown) {
  return JSON.stringify(value, (_, v: unknown) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) : v);
}
function context(ticket: Ticket, domain: keyof Artifacts) {
  fields(ticket,"owner library generation backup");
  check(isRevisionId(ticket.owner) && isRevisionId(ticket.library) && isRevisionId(ticket.backup) && version(ticket.generation));
  return Buffer.from(canonical(["NKREC",2,"20261212170803",domain,ticket]));
}
async function cryptKey(raw: Buffer, usage: "encrypt" | "decrypt") {
  check(raw.length === 32);
  return crypto.subtle.importKey("raw",new Uint8Array(raw),"AES-GCM",false,[usage]);
}
async function protect(domain: keyof Artifacts, ticket: Ticket, key: Buffer, value: unknown) {
  const bytes = Buffer.from(canonical(value));
  check(bytes.length + 28 <= limits[domain]);
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({name:"AES-GCM",iv,tagLength:128,additionalData:context(ticket,domain)},
    await cryptKey(key,"encrypt"),bytes);
  return Buffer.concat([iv,Buffer.from(data)]);
}
async function unpack(domain: keyof Artifacts, ticket: Ticket, key: Buffer, source: Buffer): Promise<unknown> {
  check(Buffer.isBuffer(source) && source.length >= 28 && source.length <= limits[domain]);
  const bytes = Buffer.from(source);
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.subarray(0,12),tagLength:128,
    additionalData:context(ticket,domain)},await cryptKey(key,"decrypt"),bytes.subarray(12));
  const json = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(plain);
  const result: unknown = JSON.parse(json);
  check(json === canonical(result));
  return result;
}
function encodeRing(ring: Configuration["wrapping"]) {
  return {active:ring.active,keys:ring.keys.map(k => ({id:k.id,raw:Buffer.from(k.raw).toString("hex")}))
    .sort((a,b) => a.id-b.id)};
}
function decodeRing(ring: unknown) {
  fields(ring,"active keys");
  check(version(ring.active) && Array.isArray(ring.keys) && ring.keys.length <= 32);
  let previous = 0;
  const keys = ring.keys.map((entry: unknown) => {
    fields(entry,"id raw");
    check(version(entry.id) && entry.id > previous && typeof entry.raw === "string" && hash(entry.raw));
    previous = entry.id;
    return {id:entry.id,raw:Buffer.from(entry.raw,"hex")};
  });
  return {active:ring.active,keys};
}
function inventory(config: Configuration, catalog: Catalog) {
  const rings = [config.wrapping,config.fingerprints];
  for (const r of catalog.requests) check(rings[0]?.keys.some(k => k.id === r.kek) &&
    rings[1]?.keys.some(k => k.id === r.mac));
  return rings.map(r => [r.active,...r.keys.map(k => k.id).sort((a,b) => a-b)]);
}
type ObjectRow = { path: string; body: string | null; digest: string | null };
async function authenticate(catalog: Catalog, config: Configuration, items: unknown) {
  check(Array.isArray(items) && items.length === catalog.requests.length);
  const keys = keyring(config);
  const objects = new Map<string,Buffer>();
  for (const [i,r] of catalog.requests.entries()) {
    const row: unknown = items[i];
    const path = "revisions/" + r.object_id;
    fields(row,"path body digest");
    check(row.path === path);
    const commit = catalog.commits.find(c => c.revision === r.revision);
    if (row.body === null) {
      check(!commit && row.digest === null);
      continue;
    }
    check(typeof row.body === "string" && row.body.length === Math.ceil(r.bytes/3)*4);
    const body = Buffer.from(row.body,"base64");
    const sha = digest(body);
    check(body.toString("base64") === row.body && row.digest === sha && (!commit || sha === commit.digest));
    const text = await keys.open(r.kek,{owner:r.owner_id,chapter:r.chapter_id,revision:r.revision,object:r.object_id},
      body,r.bytes,sha);
    check(equal(r.fingerprint,await keys.fingerprint(r.mac,r.owner_id,r.chapter_id,r.request_id,r.parent,text)));
    const saved=catalog.progress?.find(p=>p.revision===r.revision);
    if (saved) byteOffsetToUtf16(text,saved.byte_offset);
    for(const b of catalog.bookmarks??[]) if(b.revision===r.revision) byteOffsetToUtf16(text,b.byte_offset);
    objects.set(path,body);
  }
  return objects;
}

// A caller must fence writers and retain immutable objects until capture completes.
export async function capture(ticket: Ticket, catalog: Catalog, config: Configuration, offline: Buffer,
  read: (path: string, length: number) => Promise<Uint8Array | null>) {
  context(ticket,"packet");
  validate(catalog,ticket.owner);
  check(offline.length === 32 && config.wrapping.keys.length <= 32 && config.fingerprints.keys.length <= 32);
  const wrapping = encodeRing(config.wrapping), fingerprints = encodeRing(config.fingerprints);
  check(![...wrapping.keys,...fingerprints.keys].some(k => k.raw === offline.toString("hex")));
  const versions = inventory(config,catalog);
  keyring(config);
  const items: ObjectRow[] = [];
  for (const row of catalog.requests) {
    const path = "revisions/" + row.object_id;
    const bytes = await read(path,row.bytes);
    check(bytes === null || bytes.length === row.bytes);
    items.push({path,body:bytes ? Buffer.from(bytes).toString("base64") : null,digest:bytes ? digest(bytes) : null});
  }
  await authenticate(catalog,config,items);
  const secret = randomBytes(32);
  const manifest = await protect("manifest",ticket,secret,catalog.progress ? {format:catalog.bookmarks?3:2,catalog,items,versions} : {catalog,items,versions});
  const packet = await protect("packet",ticket,offline,{secret:secret.toString("hex"),wrapping,fingerprints,
    manifest:digest(manifest)});
  return {manifest,packet};
}

export async function recover(ticket: Ticket, artifacts: Artifacts, offline: Buffer, revoked: ReadonlySet<string>) {
  check(!revoked.has(ticket.backup) && artifacts.manifest.length <= limits.manifest);
  const packet = await unpack("packet",ticket,offline,artifacts.packet);
  fields(packet,"secret wrapping fingerprints manifest");
  check(typeof packet.secret === "string" && hash(packet.secret) && packet.manifest === digest(artifacts.manifest));
  const config = {wrapping:decodeRing(packet.wrapping),fingerprints:decodeRing(packet.fingerprints)};
  const data = await unpack("manifest",ticket,Buffer.from(packet.secret,"hex"),artifacts.manifest);
  const extended=!!data && Object.hasOwn(data,"format");
  fields(data,extended?"format catalog items versions":"catalog items versions");
  check(!extended || data.format===2 || data.format===3);
  validate(data.catalog,ticket.owner);
  check((data.format===3)===Object.hasOwn(data.catalog,"bookmarks"));
  check(extended===Object.hasOwn(data.catalog,"progress"));
  check(canonical(data.versions) === canonical(inventory(config,data.catalog)));
  const objects = await authenticate(data.catalog,config,data.items);
  return {catalog:data.catalog,config,objects};
}
