import type { loopback } from "../../tests/support/r2-loopback.ts";
import { inventoryObjects,limits } from "./archive.ts";
import { check,type Catalog } from "./catalog.ts";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";

type Bucket=Awaited<ReturnType<typeof loopback>>;
type Action="capture"|"verify"|"stage";
type RunState="reserved"|"working"|"draining"|"verified"|"quarantined";
const capacity=8*1024*1024;
const artifactCap=limits.packet+limits.manifest;
// Per-attempt synthetic headroom, never a provider usage reading.
export const allowance=Object.freeze({requests:480,transfer:60*1024*1024,storage:27*1024*1024,
  cpuUs:30_000_000,rss:512*1024*1024,ms:45000});
type Budget={ [K in keyof typeof allowance]:number };
let running=false;

export function inventory(bucket:Bucket) {
  check(bucket.objects.size<=64);
  let total=0;
  return JSON.stringify([...bucket.objects].map(([path,data])=>{
    total+=data.length;
    check(total<=capacity);
    return [path,digest(data)];
  }).sort());
}

export function authorize(action:Action) {
  const mode=process.env.NK_RECOVERY_ACTION;
  check(process.env.GITHUB_ACTIONS==="true" &&
    ((mode==="capture-verify" && (action==="capture" || action==="verify")) ||
     (mode==="verify-stage" && (action==="verify" || action==="stage"))));
}

export async function controlled<T>(action:Action,bucket:Bucket|undefined,
  execute:(run:{guard:()=>void;plan:(catalog:Catalog)=>void;
    get:(path:string,length:number)=>Promise<Uint8Array|null>;
    put:(path:string,bytes:Buffer)=>Promise<void>;
    retained:(bytes:number)=>void})=>Promise<T>,budget:Budget=allowance,signal?:AbortSignal) {
  if (running) throw new Error("RECOVERY_BUSY");
  check(action==="capture" || action==="stage" || action==="verify");
  check((action==="verify")===!bucket);
  const start=performance.now(),cpu=process.cpuUsage(),before=bucket?.content.usage();
  let state:RunState="reserved",gets=0,puts=0,retainedBytes=0,retries=0;
  let pending:Promise<unknown>|undefined;
  let planSet=false;
  const lengths=new Map<string,number>();
  const seen=new Set<string>();
  const multiplier=action==="stage"?2:action==="capture"?1:0;
  const spent=()=>{
    const delta=process.cpuUsage(cpu);
    return {cpuUs:delta.user+delta.system,ms:Math.round(performance.now()-start),
      rss:process.memoryUsage.rss(),peakKiB:process.resourceUsage().maxRSS};
  };
  function guard() {
    const cost=spent();
    if (state!=="working" || signal?.aborted || cost.ms>=budget.ms ||
        cost.cpuUs>=budget.cpuUs || cost.rss>=budget.rss) throw new Error("RECOVERY_STOPPED");
  }
  function plan(catalog:Catalog) {
    guard();
    check(!planSet && inventoryObjects(catalog).length<=64);
    let bytes=0;
    for (const item of inventoryObjects(catalog)) {
      check(!lengths.has(item.path) && Number.isSafeInteger(item.bytes) && item.bytes>=82);
      lengths.set(item.path,item.bytes);
      bytes+=item.bytes;
    }
    check(bytes<=capacity);
    planSet=true;
  }
  async function io<R>(op:"get"|"put",path:string,length:number,work:(b:Bucket)=>Promise<R>) {
    guard();
    const id=op+path;
    check(bucket && !pending && planSet && !seen.has(id) && lengths.get(path)===length &&
      (op==="get" || action==="stage"));
    seen.add(id);
    if (op==="get") gets++; else puts++;
    const prior=bucket.content.usage();
    const task=work(bucket);
    pending=task;
    try { return await task; }
    finally {
      pending=undefined;
      const after=bucket.content.usage();
      const attempts=op==="get"?after.getAttempts-prior.getAttempts:after.putAttempts-prior.putAttempts;
      retries+=Math.max(0,attempts-1);
      check(attempts>=1 && attempts<=3 && after.offeredBytes-prior.offeredBytes<=3*length &&
        after.receivedBytes-prior.receivedBytes<=3*length);
      guard();
    }
  }
  running=true;
  try {
    for (const key of Object.keys(allowance) as (keyof Budget)[])
      check(Number.isSafeInteger(budget[key]) && budget[key]>0 && budget[key]<=allowance[key]);
    // Keep a fifth unallocated even when all 64 paths need all three transport attempts.
    if (budget.requests*0.8<multiplier*64*3 || budget.transfer*0.8<multiplier*capacity*3 ||
        budget.storage*0.8<artifactCap+(action==="stage"?capacity:0)) throw new Error("RECOVERY_BUDGET");
    state="working";
    guard();
    const work=async()=>{
      const value=await execute({guard,plan,
        get:(path,length)=>io("get",path,length,b=>b.content.getEnvelope(path,length)),
        put:(path,bytes)=>io("put",path,bytes.length,async b=>{
          if (await b.content.createEnvelope(path,bytes)!=="created") throw new Error("AMBIGUOUS_OBJECT");
        }),
        retained(bytes) {guard();check(Number.isSafeInteger(bytes) && bytes>=0 && bytes<=artifactCap);retainedBytes=bytes;},
      });
      guard();
      check(!pending && (!bucket || (planSet && gets===lengths.size)));
      return value;
    };
    const result=bucket?await bucket.exclusive(action==="stage",work):await work();
    state="verified";
    return result;
  } finally {
    if (state!=="verified") {
      state="draining";
      // The signed loopback adapter imposes a total request deadline, including retries.
      if (pending) await pending.catch(()=>undefined);
      state="quarantined";
    }
    const after=bucket?.content.usage();
    const delta=after && before?{getAttempts:after.getAttempts-before.getAttempts,
      putAttempts:after.putAttempts-before.putAttempts,offered:after.offeredBytes-before.offeredBytes,
      received:after.receivedBytes-before.receivedBytes}:undefined;
    running=false;
    if (bucket && action==="stage")
      retainedBytes=[...bucket.objects.values()].reduce((sum,value)=>sum+value.length,0);
    console.log("RECOVERY_RUN",JSON.stringify({action,state,gets,puts,...delta,retainedBytes,
      retries,
      projectedByteDaysAtOneDay:retainedBytes,...spent()}));
  }
}
