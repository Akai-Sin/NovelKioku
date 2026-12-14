import { randomBytes,randomUUID } from "node:crypto";
import { mkdirSync,mkdtempSync,opendirSync,realpathSync,rmSync,unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import { canonical,capture,limits,parseTicket,recover,type Ticket } from "./archive.ts";
import { artifactDirectory } from "./artifacts.ts";
import { generationStore,type parseCheckpoint } from "./checkpoint.ts";
import { allowance,controlled } from "./orchestration.ts";
import { check } from "./catalog.ts";

type Source=Awaited<ReturnType<typeof recover>>;
type Checkpoint=ReturnType<typeof parseCheckpoint>;
type Copy="primary"|"reserve";
type Entry={head:Checkpoint;keyId:number;keyHash:string;bytes:number;catalogHash:string};
type Intent=Readonly<{action:"history"|"prune";ticket:Readonly<Ticket>;latest:Checkpoint}>;
type Authority={
  key:(id:number,copy:Copy)=>Buffer|undefined;
  revoked:ReadonlySet<string>;
  disabled:ReadonlySet<number>;
};
const pathBudget=limits.packet+limits.manifest;

// Read a fixed number of entries. Unknown files, unfinished generations and extra
// claims veto pruning. Directory names can never supply a trusted checkpoint.
function exactDirectory(path:string,names:string[]) {
  const remaining=new Set(names);
  const dir=opendirSync(path,{bufferSize:8});
  try {
    for (let i=0;i<=names.length;i++) {
      const entry=dir.readSync();
      if (!entry) {check(!remaining.size);return;}
      check(!entry.isSymbolicLink() && remaining.delete(entry.name));
    }
    throw new Error("RETENTION_INVENTORY");
  } finally {dir.closeSync();}
}

function supervisor(root:string,owner:string,authority:Authority,guard:()=>void) {
  const library=randomUUID();
  const store=generationStore(root,owner,library,null,authority.revoked);
  const files=artifactDirectory(root);
  const entries=new Map<number,Entry>();
  let latest:Checkpoint|undefined;
  let pending:Intent|undefined;
  let busy=false,ambiguous=false,bytes=0,reads=0,checks=0,removed=0;
  const dependencies=new Set<string>();
  async function single<T>(work:()=>Promise<T>) {
    guard();
    if (busy) throw new Error("RETENTION_BUSY");
    busy=true;
    try {return await work();} finally {busy=false;}
  }
  function lookup(input:unknown) {
    const ticket=parseTicket(input);
    const entry=entries.get(ticket.generation);
    check(entry && canonical(ticket)===canonical(entry.head.ticket));
    check(!authority.revoked.has(ticket.backup) && !authority.disabled.has(entry.keyId));
    return entry;
  }
  function read(entry:Entry) {
    guard();
    check(++reads<=128);
    const pair=files.read(entry.head.ticket);
    check(digest(pair.packet)===entry.head.packet && digest(pair.manifest)===entry.head.manifest);
    return pair;
  }
  async function verify(entry:Entry,copy:Copy) {
    check(++checks<=48 && latest && lookup(entry.head.ticket)===entry);
    const key=authority.key(entry.keyId,copy);
    check(key && key.length===32);
    const value=entry.head===latest?await store.open(latest,key):
      await recover(entry.head.ticket,read(entry),key,authority.revoked);
    check(lookup(entry.head.ticket)===entry && authority.key(entry.keyId,copy)?.equals(key));
    check(digest(Buffer.from(canonical(value.catalog)))===entry.catalogHash);
    read(entry);
    return value;
  }
  function eligible(entry:Entry) {
    check(!ambiguous && latest && latest.ticket.generation===3 && entries.size===3 &&
      entry.head.ticket.generation===1 && lookup(entry.head.ticket)===entry);
    files.rejectSuccessor(latest.ticket);
    exactDirectory(root,[...entries.values()].flatMap(({head})=>[head.ticket.backup,"claim-"+head.ticket.generation]));
    for (const item of entries.values()) {
      const {backup,generation}=item.head.ticket;
      check(lookup(item.head.ticket)===item);
      read(item);
      const reserveKey=authority.key(item.keyId,"reserve");
      check(reserveKey && digest(reserveKey)===item.keyHash);
      exactDirectory(join(root,backup),["packet.nkr","manifest.nkr"]);
      exactDirectory(join(root,"claim-"+generation),[]);
    }
  }
  function reserve(size:number,available:number) {
    check(Number.isSafeInteger(available) && available<=allowance.storage &&
      (bytes+size)<=available*0.8);
  }
  return {
    add(source:Source,keyId:number,available:number=allowance.storage) {
      return single(async()=>{
        const generation=(latest?.ticket.generation??0)+1;
        check(!pending && !ambiguous && generation<=3 && !authority.disabled.has(keyId));
        reserve(pathBudget,available);
        const ticket={owner,library,generation,backup:randomUUID()};
        const key=authority.key(keyId,"primary");
        check(key && key.length===32);
        const catalog={...source.catalog,novels:source.catalog.novels.map((n,i)=>
          i===0?{...n,title:"Bản kiểm thử "+generation}:n)};
        const pair=await capture(ticket,catalog,source.config,key,async path=>source.objects.get(path)??null);
        const size=pair.packet.length+pair.manifest.length;
        reserve(size,available);
        check(bytes+size<=pathBudget);
        guard();
        ambiguous=true;
        const receipt=await store.stage(ticket,pair,key);
        const head=await store.commit(receipt,key,guard);
        const entry={head,keyId,keyHash:digest(key),bytes:size,catalogHash:digest(Buffer.from(canonical(catalog)))};
        entries.set(generation,entry);
        latest=head;
        bytes+=size;
        const verified=await verify(entry,"reserve");
        for (const ring of ["wrapping","fingerprints"] as const)
          for (const version of verified.config[ring].keys) dependencies.add(ring+"-"+version.id);
        ambiguous=false;
        return head;
      });
    },
    issue(action:Intent["action"],input:unknown):Intent {
      guard();
      const entry=lookup(input);
      check(!busy && !pending && latest && entry.head!==latest);
      if (action==="prune") eligible(entry);
      else check(action==="history");
      pending=Object.freeze({action,ticket:entry.head.ticket,latest});
      return pending;
    },
    restore(head:Checkpoint,copy:Copy) {
      return single(async()=>{
        check(head===latest);
        return verify(lookup(head.ticket),copy);
      });
    },
    history(intent:Intent,copy:Copy) {
      return single(async()=>{
        check(intent===pending && intent.action==="history" && intent.latest===latest);
        pending=undefined;
        files.rejectSuccessor(intent.latest.ticket);
        const result=await verify(lookup(intent.ticket),copy);
        files.rejectSuccessor(intent.latest.ticket);
        check(latest===intent.latest);
        return result;
      });
    },
    prune(intent:Intent,approval:"prune-disposable",interrupt=false) {
      return single(async()=>{
        check(approval==="prune-disposable" && intent===pending && intent.action==="prune" && intent.latest===latest);
        pending=undefined;
        const candidate=lookup(intent.ticket);
        eligible(candidate);
        for (const entry of entries.values()) await verify(entry,"reserve");
        eligible(candidate);
        guard();
        ambiguous=true;
        // No await, caller path, recursive removal or claim deletion in this operation.
        const folder=join(root,candidate.head.ticket.backup);
        const packetBytes=read(candidate).packet.length;
        unlinkSync(join(folder,"packet.nkr"));
        bytes-=packetBytes;
        if (interrupt) throw new Error("PRUNE_INTERRUPTED");
        unlinkSync(join(folder,"manifest.nkr"));
        exactDirectory(folder,[]);
        entries.delete(candidate.head.ticket.generation);
        bytes-=candidate.bytes-packetBytes;
        removed++;
        ambiguous=false;
      });
    },
    canRetire(id:number) {
      return (id===1 || id===2) && !busy && !pending && !ambiguous && ![...entries.values()].some(e=>e.keyId===id);
    },
    stats:()=>({generations:entries.size,latest:latest?.ticket.generation,bytes,reads,checks,removed,
      requiredRingVersions:dependencies.size,ambiguous}),
  };
}

// Only an internally allocated disposable root is ever eligible for this drill.
// The independent operator evidence is read-only input, never a deletion target.
export async function retentionDrill(owner:string,source:Source,approval:"synthetic-only",
  scenario:"interrupt"|"conflict"|"clean"="clean") {
  check(approval==="synthetic-only");
  return controlled("verify",undefined,async run=>{
    const start=performance.now(),cpu=process.cpuUsage();
    const root=realpathSync.native(mkdtempSync(join(tmpdir(),"nk-retention-")));
    try {
      const primary=new Map([[1,randomBytes(32)],[2,randomBytes(32)]]);
      const reserve=new Map([...primary].map(([id,value])=>[id,Buffer.from(value)]));
      const revoked=new Set<string>(),disabled=new Set<number>();
      const control=supervisor(root,owner,{
        key:(id,copy)=>(copy==="primary"?primary:reserve).get(id),revoked,disabled,
      },run.guard);
      let refused=0;
      async function refuse(operation:()=>unknown,reason="RECOVERY_REJECTED") {
        try {await operation();}
        catch (error) {
          check(error instanceof Error && error.message===reason);
          refused++;
          return;
        }
        throw new Error("RETENTION_EXPECTED_REFUSAL");
      }
      await refuse(()=>control.add(source,1,1));
      const first=await control.add(source,1);
      const second=await control.add(source,1);
      const third=await control.add(source,2);
      const original=control.stats().bytes;
      check(control.stats().generations===3 && !control.canRetire(1) && !control.canRetire(2));
      await refuse(()=>control.add(source,2));
      await refuse(()=>control.issue("prune",third.ticket));
      await refuse(()=>control.issue("prune",second.ticket));
      await refuse(()=>control.issue("prune",{...first.ticket,backup:randomUUID()}));
      await refuse(()=>control.issue("history",{...second.ticket,owner:randomUUID()}));
      await refuse(()=>control.issue("history",{...second.ticket,library:randomUUID()}));
      await refuse(()=>control.restore(second,"reserve"));
      primary.delete(2);
      await refuse(()=>control.restore(third,"primary"));
      primary.set(2,randomBytes(32));
      await refuse(()=>control.restore(third,"primary"),"GENERATION_REJECTED");
      primary.delete(2);
      const current=await control.restore(third,"reserve");
      check(current.objects.size===source.objects.size);
      const request=control.issue("history",second.ticket);
      await refuse(()=>control.issue("prune",first.ticket));
      await refuse(()=>control.history({...request},"reserve"));
      const reading=control.history(request,"reserve");
      await refuse(()=>control.restore(third,"reserve"),"RETENTION_BUSY");
      const older=await reading;
      check(older.catalog.novels[0]?.title==="Bản kiểm thử 2" &&
        current.catalog.novels[0]?.title==="Bản kiểm thử 3" && control.stats().latest===3);
      await refuse(()=>control.history(request,"reserve"));
      const saved=reserve.get(2);
      check(saved);
      const stale=control.issue("prune",first.ticket);
      reserve.delete(2);
      await refuse(()=>control.prune(stale,"prune-disposable"));
      reserve.set(2,saved);
      await refuse(()=>control.prune(stale,"prune-disposable"));
      check(control.stats().bytes===original);
      const plan=control.issue("prune",first.ticket);
      await refuse(()=>control.prune({...plan},"prune-disposable"));
      if (scenario==="conflict") {
        mkdirSync(join(root,"claim-4"),{mode:0o700});
        await refuse(()=>control.prune(plan,"prune-disposable"));
        await refuse(()=>control.issue("prune",first.ticket));
        check(control.stats().bytes===original && control.stats().removed===0);
      } else {
        if (scenario==="interrupt") {
          await refuse(()=>control.prune(plan,"prune-disposable",true),"PRUNE_INTERRUPTED");
          check(control.stats().ambiguous && !control.canRetire(1));
        } else {
          await control.prune(plan,"prune-disposable");
          check(control.stats().generations===2 && control.stats().bytes<original && !control.canRetire(1));
        }
        await refuse(()=>control.issue("prune",first.ticket));
        await control.history(control.issue("history",second.ticket),"reserve");
        await control.restore(third,"reserve");
        const revoke=control.issue("history",second.ticket);
        revoked.add(second.ticket.backup);
        await refuse(()=>control.history(revoke,"reserve"));
        await control.restore(third,"reserve");
        disabled.add(2);
        await refuse(()=>control.restore(third,"reserve"));
      }
      disabled.add(1);
      await refuse(()=>control.issue("history",first.ticket));
      const stats=control.stats(),used=process.cpuUsage(cpu);
      check(stats.latest===3 && stats.requiredRingVersions>0);
      run.retained(stats.bytes);
      console.log("RETENTION_DRILL_OK",JSON.stringify({...stats,scenario,refused,original,
        projectedByteDaysAtOneDay:stats.bytes,ms:Math.round(performance.now()-start),
        cpuUs:used.user+used.system,peakKiB:process.resourceUsage().maxRSS}));
    } finally {
      // End of the entire synthetic test environment, separate from the prune operation.
      rmSync(root,{recursive:true,force:true});
    }
  });
}
