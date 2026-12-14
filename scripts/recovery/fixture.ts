import assert from "node:assert/strict";
import { tick } from "./timing.ts";
import { artifactDirectory } from "./artifacts.ts";
import { resolve } from "node:path";
import { generationStore,parseCheckpoint } from "./checkpoint.ts";
import { verifyPortableHistory } from "./portable.ts";
import { readSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { inventoryObjects, capture, recover, canonical } from "./archive.ts";
import { check } from "./catalog.ts";
import { authorize,controlled,inventory } from "./orchestration.ts";
import { fenced,snapshot } from "./operator.ts";
import type { Configuration } from "../../src/infrastructure/postgres/envelope.ts";
import type { loopback } from "../../tests/support/r2-loopback.ts";

// Input is a bounded private pipe from the disposable supervisor.
function input(limit:number) {
  check(process.env.GITHUB_ACTIONS==="true");
  const bytes=Buffer.alloc(limit+1);
  let size=0;
  while (size<=limit) {
    const count=readSync(0,bytes,size,bytes.length-size,null);
    if (!count) break;
    size+=count;
  }
  check(size>=32 && size<=limit);
  return bytes.subarray(0,size);
}
export async function receiveBackup() {
  authorize("verify");
  return controlled("verify",undefined,async run=>{
    const started=performance.now();
    const bytes=input(32+1024);
    try {
      const json=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes.subarray(32));
      const head=parseCheckpoint(JSON.parse(json));
      check(json===canonical(head));
      const {owner,library}=head.ticket;
      const store=generationStore(resolve("archives"),owner,library,head,new Set());
      const recoveredArchive=await store.receive(resolve("../nkverify/archives"),head,bytes.subarray(0,32));
      run.retained(recoveredArchive.artifactBytes);
      const key=bytes.subarray(0,32);
      const damaged=artifactDirectory(resolve("archives")).read(head.ticket);
      damaged.manifest[0]=damaged.manifest.readUInt8(0)^1;
      await assert.rejects(recover(head.ticket,damaged,key,new Set()),/RECOVERY_REJECTED/);
      await assert.rejects(store.open({...head,ticket:{...head.ticket,generation:head.ticket.generation+1}},key),
        /GENERATION_REJECTED/);
      await assert.rejects(store.open(head,Buffer.alloc(0)),/GENERATION_REJECTED/);
      const revoked=generationStore(resolve("archives"),owner,library,head,new Set());
      revoked.revoke(head.ticket.backup);
      await assert.rejects(revoked.open(head,key),/GENERATION_REJECTED/);
      await store.open(head,key);
      console.log("RECEIVED_FAULTS_REJECTED_OK");
      console.log("GENERATION_RECEIVED_OK");
      const verify=async()=>{await store.open(head,bytes.subarray(0,32));};
      run.guard();
      console.log("RECOVERY_TRANSFER_MS",Math.round(performance.now()-started));
      return {owner,recoveredArchive,verify};
    } catch { throw new Error("GENERATION_REJECTED"); }
  });
}

export async function backup(owner: string, config: Configuration, sql: (s: string) => string,
  bucket: Awaited<ReturnType<typeof loopback>>) {
  authorize("capture");
  authorize("verify");
  const key = input(32);
  const ticket = {owner,library:randomUUID(),generation:1,backup:randomUUID()};
  const start = performance.now();
  const {archive,checkpoint,before,after,catalog,snapshotAt}=await controlled("capture",bucket,run=>
    fenced("nkverify",sql,async live=>{
      const snapshotAt=tick();
      const catalog=snapshot(sql,owner);
      verifyPortableHistory(catalog,false);
      check(catalog.progress?.length===3 && catalog.bookmarks?.length===3);
      run.plan(catalog);
      const baseline=inventory(bucket);
      const unchanged=()=>{
        live();
        check(canonical(catalog)===canonical(snapshot(sql,owner)) && baseline===inventory(bucket));
        run.guard();
      };
      check(bucket.objects.size===inventoryObjects(catalog).length-2 &&
        catalog.requests.every(r=>bucket.objects.has("revisions/"+r.object_id)===(r.request_id!=="absent")));
      const before=bucket.content.usage();
      const archive=await capture(ticket,catalog,config,key,run.get);
      unchanged();
      const after=bucket.content.usage();
      check(after.putAttempts===before.putAttempts && after.getAttempts-before.getAttempts===inventoryObjects(catalog).length);
      const store=generationStore(resolve("archives"),owner,ticket.library,null,new Set());
      const verifyStart=performance.now();
      const receipt=await store.stage(ticket,archive,key);
      run.retained(archive.manifest.length+archive.packet.length);
      const checkpoint=await store.commit(receipt,key,unchanged);
      await store.open(checkpoint,key);
      unchanged();
      console.log("RECOVERY_VERIFY_MS",Math.round(performance.now()-verifyStart));
      return {archive,checkpoint,before,after,catalog,snapshotAt};
    }));
  const captureMs=Math.round(performance.now()-start);
  // One committed edit after publication on the disposable, single-writer source.
  const title="Sau thời điểm sao lưu";
  check(catalog.novels.some(n=>n.novel_id===owner && n.title!==title));
  sql(`BEGIN; SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='3s';
    UPDATE novelkioku_private.novels SET title='${title}'
    WHERE owner_id='${owner}' AND novel_id='${owner}'; COMMIT;`);
  const newestAt=tick();
  const expected={...catalog,novels:catalog.novels.map(n=>n.novel_id===owner?{...n,title}:n)};
  check(canonical(snapshot(sql,owner))===canonical(expected));
  // Append to the same private pipe as the portable fixture. No on-disk pointer.
  writeFileSync(3,"."+owner+"."+snapshotAt+","+newestAt+"."+Buffer.from(canonical(checkpoint)).toString("base64"));
  console.log("GENERATION_COMMITTED_OK");
  console.log("INDEPENDENT_CAPTURE_OK",JSON.stringify({ms:captureMs,
    manifest:archive.manifest.length,packet:archive.packet.length,counts:catalog.counts,
    overhead:archive.manifest.length+archive.packet.length-(after.receivedBytes-before.receivedBytes),
    reads:after.getAttempts-before.getAttempts,bytes:after.receivedBytes-before.receivedBytes,
    rssMaxKiB:process.resourceUsage().maxRSS}));
}
