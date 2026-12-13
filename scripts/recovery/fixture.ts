import { verifyPortableHistory } from "./portable.ts";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { inventoryObjects, capture, limits, type Ticket } from "./archive.ts";
import { check } from "./catalog.ts";
import { snapshot } from "./operator.ts";
import { digest, type Configuration } from "../../src/infrastructure/postgres/envelope.ts";
import type { loopback } from "../../tests/support/r2-loopback.ts";

export function offline() {
  check(process.env.GITHUB_ACTIONS === "true");
  const value = readFileSync(0);
  check(value.length === 32);
  return value;
}
export function readFile(path: string, limit: number) {
  const stat = statSync(path);
  check(stat.isFile() && stat.size <= limit);
  return readFileSync(path);
}
export function files() {
  const ticket: Ticket = JSON.parse(readFile("checkpoint.json",1024).toString("utf8"));
  return {ticket,artifacts:{packet:readFile("keys.nkr",limits.packet),manifest:readFile("generation.nkr",limits.manifest)}};
}

export async function backup(owner: string, config: Configuration, sql: (s: string) => string,
  bucket: Awaited<ReturnType<typeof loopback>>) {
  const key = offline();
  const ticket = {owner,library:randomUUID(),generation:1,backup:randomUUID()};
  const start = performance.now();
  const catalog = snapshot(sql,owner);
  verifyPortableHistory(catalog,false);
  check(catalog.progress?.length===3 && catalog.bookmarks?.length===3);
  const inventory = () => JSON.stringify([...bucket.objects].map(([path,body]) => [path,digest(body)]));
  const baseline = inventory();
  check(bucket.objects.size === inventoryObjects(catalog).length - 2 &&
    catalog.requests.every(r => bucket.objects.has("revisions/"+r.object_id) === (r.request_id !== "absent")));
  const before = bucket.content.usage();
  const archive = await capture(ticket,catalog,config,key,(path,len) => bucket.content.getEnvelope(path,len));
  check(JSON.stringify(catalog) === JSON.stringify(snapshot(sql,owner)));
  const after = bucket.content.usage();
  check(baseline === inventory());
  check(after.putAttempts === before.putAttempts && after.getAttempts-before.getAttempts === inventoryObjects(catalog).length);
  const options = {flag:"wx",mode:0o600};
  writeFileSync("generation.nkr",archive.manifest,options);
  writeFileSync("keys.nkr",archive.packet,options);
  writeFileSync("checkpoint.json",JSON.stringify(ticket),options);
  console.log("INDEPENDENT_CAPTURE_OK",JSON.stringify({ms:Math.round(performance.now()-start),
    manifest:archive.manifest.length,packet:archive.packet.length,counts:catalog.counts,
    overhead:archive.manifest.length+archive.packet.length-(after.receivedBytes-before.receivedBytes),
    reads:after.getAttempts-before.getAttempts,bytes:after.receivedBytes-before.receivedBytes,
    rssMaxKiB:process.resourceUsage().maxRSS}));
}
