import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";
import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { linkSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,
  symlinkSync,truncateSync,unlinkSync,writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join,sep } from "node:path";
import { limits,parseTicket,type Artifacts,type Ticket } from "../../scripts/recovery/archive.ts";
import { generationStore,parseCheckpoint } from "../../scripts/recovery/checkpoint.ts";
import { artifactDirectory } from "../../scripts/recovery/artifacts.ts";

const denied=/^Error: GENERATION_REJECTED$/;

export async function generationCases(ticket:Ticket,key:Buffer,versions:Artifacts[],
  create:(value:Ticket)=>Promise<Artifacts>) {
  const base=realpathSync.native(mkdtempSync(join(tmpdir(),"nk-generation-")));
  function directory() {
    const path=join(base,randomUUID());
    mkdirSync(path,{mode:0o700});
    return path;
  }
  const {owner,library}=ticket;
  const setup=(root:string,head:unknown=null)=>generationStore(root,owner,library,head,new Set());
  const next=()=>({...ticket,generation:2,backup:randomUUID()});
  const start=performance.now();
  try {
    const root=directory(),store=setup(root);
    const pair=versions.at(-1);
    assert.ok(pair);
    for (const bad of [null,[],{...ticket,path:"../"},{...ticket,backup:"../x"},
      {...ticket,generation:0},{...ticket,generation:1.1},{...ticket,generation:2**32},
      {...ticket,generation:"1"},{...ticket,library:null},{...ticket,owner:owner.toUpperCase()+"!"},
      {...ticket,[Symbol()]:1},Object.create(ticket),Object.defineProperty({...ticket},"owner",{get:()=>owner})]) {
      assert.throws(()=>parseTicket(bad));
      await assert.rejects(store.stage(bad,pair,key),denied);
    }
    for (const bad of [{owner:randomUUID()},{library:randomUUID()},{generation:2},{backup:randomUUID()}])
      await assert.rejects(store.stage({...ticket,...bad},pair,key),denied);
    await assert.rejects(store.stage(ticket,pair,randomBytes(32)),denied);
    for (const part of ["packet","manifest"] as const) {
      for (const data of [Buffer.alloc(0),Buffer.alloc(limits[part]+1),pair[part].subarray(1),Buffer.alloc(limits[part])])
        await assert.rejects(store.stage(ticket,{...pair,[part]:data},key),denied);
    }
    const other=await create(ticket);
    await assert.rejects(store.stage(ticket,{...pair,packet:other.packet},key),denied);
    await assert.rejects(store.stage(ticket,{...pair,extra:"x"},key),denied);
    assert.equal(readdirSync(root).length,0);

    for (const legacy of versions.slice(0,-1)) {
      const isolated=setup(directory());
      const head=await isolated.commit(await isolated.stage(ticket,legacy,key),key);
      await isolated.open(head,key);
    }
    const staged=await Promise.allSettled([store.stage(ticket,pair,key),store.stage(ticket,pair,key)]);
    const success=staged.find(r=>r.status==="fulfilled");
    assert.ok(success && staged.filter(r=>r.status==="rejected").length===1);
    const receipt=success.value;
    await assert.rejects(store.open(receipt,key),denied);
    await assert.rejects(store.commit({...receipt},key),denied);
    await assert.rejects(setup(root).commit(receipt,key),denied);
    const head=await store.commit(receipt,key);
    await assert.rejects(store.commit(receipt,key),denied);
    for (const invalid of [{...head,packet:"x"},{...head,extra:true},{...head,ticket:{...ticket,generation:-1}}])
      assert.throws(()=>parseCheckpoint(invalid));
    assert.throws(()=>generationStore(root,randomUUID(),library,head,new Set()));
    assert.throws(()=>generationStore(root,owner,library,head,new Set([ticket.backup])));
    await assert.rejects(store.open({...head,manifest:"0".repeat(64)},key),denied);
    const replica=setup(directory(),head);
    await replica.receive(root,head,key);
    await assert.rejects(replica.receive(root,head,key),denied);
    await replica.open(head,key);

    // Interrupt the real writer after writing the first ciphertext, before receipt issuance.
    const fault=next(),valid=await create(fault);
    const flush=mock.method(fs,"fsyncSync",()=>{throw new Error("INJECTED");});
    syncBuiltinESMExports();
    try {
      await assert.rejects(store.stage(fault,valid,key),denied);
      assert.equal(flush.mock.callCount(),1);
    } finally {
      flush.mock.restore();
      syncBuiltinESMExports();
    }
    assert.deepEqual(readdirSync(join(root,fault.backup)),["manifest.nkr"]);
    await store.open(head,key);
    const interrupted=next();
    const folder=join(root,interrupted.backup);
    mkdirSync(folder,{mode:0o700});
    writeFileSync(join(folder,"manifest.nkr"),pair.manifest.subarray(0,32),{flag:"wx",mode:0o600});
    await assert.rejects(store.stage(interrupted,await create(interrupted),key),denied);
    assert.equal(readFileSync(join(folder,"manifest.nkr")).length,32);
    await store.open(head,key);
    assert.throws(()=>setup(root+sep+".."+sep+"x"));
    assert.throws(()=>setup("."));
    const alias=join(base,"alias");
    symlinkSync(root,alias,"junction");
    assert.throws(()=>setup(alias));
    const link=next();
    symlinkSync(join(root,ticket.backup),join(root,link.backup),"junction");
    assert.throws(()=>artifactDirectory(root).read(link));
    await assert.rejects(store.stage(link,await create(link),key),denied);
    const path=join(root,ticket.backup,"packet.nkr");
    const copy=join(root,"link");
    linkSync(path,copy);
    await assert.rejects(store.open(head,key),denied);
    unlinkSync(copy);

    for (const part of ["packet","manifest"] as const) {
      const t=next(),bytes=await create(t);
      const pending=await store.stage(t,bytes,key);
      const file=join(root,t.backup,part+".nkr");
      truncateSync(file,limits[part]+1);
      await assert.rejects(store.commit(pending,key),denied);
      truncateSync(file,12);
      assert.throws(()=>artifactDirectory(root).read(t));
      if(process.platform!=="win32") {
        unlinkSync(file);
        symlinkSync(path,file);
        assert.throws(()=>artifactDirectory(root).read(t));
      }
    }
    const cancelled=next();
    const cancelledReceipt=await store.stage(cancelled,await create(cancelled),key);
    await assert.rejects(store.commit(cancelledReceipt,key,()=>{throw new Error("FENCE_LOST");}),denied);
    await store.open(head,key);
    const changed=next();
    const ready=await store.stage(changed,await create(changed),key);
    const substituted=await create(changed);
    const publishing=store.commit(ready,key);
    for (const part of ["packet","manifest"] as const)
      writeFileSync(join(root,changed.backup,part+".nkr"),substituted[part]);
    await assert.rejects(publishing,denied);
    const revoked=next();
    const blocked=store.commit(await store.stage(revoked,await create(revoked),key),key);
    store.revoke(revoked.backup);
    await assert.rejects(blocked,denied);
    await store.open(head,key);

    const a=next(),b=next(),competitor=setup(root,head);
    const one=await store.stage(a,await create(a),key);
    const two=await competitor.stage(b,await create(b),key);
    const race=await Promise.allSettled([store.commit(one,key),competitor.commit(two,key)]);
    const won=race.find(r=>r.status==="fulfilled");
    assert.ok(won && race.filter(r=>r.status==="rejected").length===1);
    const latest=won.value;
    const active=latest.ticket.backup===a.backup?store:competitor;
    await assert.rejects(setup(root,head).open(head,key),denied);
    await assert.rejects(active.open(head,key),denied);
    await assert.rejects(active.stage(ticket,pair,key),denied);
    await active.open(latest,key);
    const reading=active.open(latest,key);
    active.revoke(latest.ticket.backup);
    await assert.rejects(reading,denied);
    await assert.rejects(active.open(latest,key),denied);
    await assert.rejects(active.open(head,key),denied);
    console.log("GENERATION_FILES_OK",JSON.stringify({formats:versions.length,ms:Math.round(performance.now()-start),
      rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally { rmSync(base,{recursive:true,force:true}); }
}
