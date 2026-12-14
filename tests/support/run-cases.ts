import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { allowance,controlled,inventory } from "../../scripts/recovery/orchestration.ts";
import { capture,inventoryObjects,type Ticket } from "../../scripts/recovery/archive.ts";
import type { Catalog } from "../../scripts/recovery/catalog.ts";
import type { Configuration } from "../../src/infrastructure/postgres/envelope.ts";
import { loopback } from "./r2-loopback.ts";

export async function runCases(ticket:Ticket,catalog:Catalog,config:Configuration,key:Buffer,bytes:Buffer) {
  const item=inventoryObjects(catalog)[0];
  assert.ok(item);
  for (const limits of [{requests:479},{transfer:1},{storage:1},{rss:1}]) {
    const bucket=await loopback();
    try {
      let entered=false;
      await assert.rejects(controlled("stage",bucket,async()=>{entered=true;},{...allowance,...limits}));
      assert.ok(!entered && bucket.calls.length===0);
    } finally {bucket.close();}
  }
  await assert.rejects(controlled("verify",undefined,async run=>{
    await new Promise(resolve=>setTimeout(resolve,10));
    run.guard();
  },{...allowance,ms:1}),/RECOVERY_STOPPED/);
  const controller=new AbortController();
  const blocked=await loopback();
  try {
    blocked.objects.set(item.path,bytes);
    const reached=Promise.withResolvers<void>(),resume=Promise.withResolvers<void>();
    blocked.state.beforeGet=async()=>{reached.resolve();await resume.promise;};
    const task=controlled("capture",blocked,async run=>{
      run.plan(catalog);
      const read=run.get(item.path,item.bytes);
      await assert.rejects(run.get(item.path,item.bytes));
      return read;
    },allowance,controller.signal);
    await reached.promise;
    try {
      controller.abort();
      await assert.rejects(controlled("verify",undefined,async()=>{}),/RECOVERY_BUSY/);
      await assert.rejects(blocked.content.createEnvelope("revisions/"+randomUUID(),bytes));
      assert.equal(blocked.objects.size,1);
    } finally { resume.resolve(); }
    await assert.rejects(task,/RECOVERY_STOPPED/);
    await assert.rejects(blocked.exclusive(true,async()=>{}),/STORE_FENCED/);
  } finally {blocked.close();}
  await controlled("verify",undefined,async run=>run.guard());
  for (const fault of ["unavailable","missing","tamper","mutation"]) {
    const bucket=await loopback();
    try {
      bucket.objects.set(item.path,bytes);
      const baseline=inventory(bucket);
      bucket.state.fault=fault;
      if (fault==="mutation") bucket.state.beforeGet=async()=>{
        bucket.objects.set("revisions/"+randomUUID(),bytes);
      };
      await assert.rejects(controlled("capture",bucket,async run=>{
        run.plan(catalog);
        await capture(ticket,catalog,config,key,run.get);
        if (inventory(bucket)!==baseline) throw new Error("INVENTORY_CHANGED");
      }),fault==="mutation"?/INVENTORY_CHANGED/:/RECOVERY_REJECTED|R2_UNAVAILABLE|INVALID_ENVELOPE/);
      assert.equal(bucket.calls.length,fault==="unavailable"?3:1);
    } finally {bucket.close();}
  }
  for (const fault of ["lost","collision","none"]) {
    const bucket=await loopback();
    try {
      if (fault==="collision") bucket.objects.set(item.path,bytes);
      bucket.state.fault=fault;
      const result=controlled("stage",bucket,async run=>{
        run.plan(catalog);
        await run.put(item.path,bytes);
        const read=await run.get(item.path,item.bytes);
        assert.ok(read && bytes.equals(read));
      });
      if (fault==="none") await result;
      else await assert.rejects(result,/AMBIGUOUS_OBJECT|R2_UNAVAILABLE/);
      assert.ok(bucket.calls.length<=3 && bucket.objects.size===1);
    } finally {bucket.close();}
  }
  console.log("RECOVERY_CONTROL_OK");
}
