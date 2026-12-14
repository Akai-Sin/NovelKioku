import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import { isRevisionId } from "../../src/shared/revision-values.ts";
import { artifactDirectory } from "./artifacts.ts";
import { canonical,exactRecord,limits,parseTicket,recover,type Artifacts,type Ticket } from "./archive.ts";
import { check,hash } from "./catalog.ts";

type Checkpoint=Readonly<{ticket:Readonly<Ticket>;packet:string;manifest:string}>;
type Receipt=Readonly<{ticket:Readonly<Ticket>}>;

export function parseCheckpoint(input:unknown):Checkpoint {
  const {ticket,packet,manifest}=exactRecord(input,"ticket packet manifest");
  check(typeof packet==="string" && hash(packet) && typeof manifest==="string" && hash(manifest));
  return Object.freeze({ticket:parseTicket(ticket),packet,manifest});
}
function snapshot(input:unknown):Artifacts {
  const {packet,manifest}=exactRecord(input,"packet manifest");
  check(Buffer.isBuffer(packet) && packet.length>=28 && packet.length<=limits.packet &&
    Buffer.isBuffer(manifest) && manifest.length>=28 && manifest.length<=limits.manifest);
  return {packet:Buffer.from(packet),manifest:Buffer.from(manifest)};
}
function matches(pair:Artifacts,head:Checkpoint) {
  check(digest(pair.packet)===head.packet && digest(pair.manifest)===head.manifest);
}
function reject():never { throw new Error("GENERATION_REJECTED"); }

// Single trusted supervisor per library. Bootstrap only from independent custody,
// never by taking the highest generation number found in the artifact directory.
export function generationStore(root:string,owner:string,library:string,initial:unknown,revocations:ReadonlySet<string>) {
  const files=artifactDirectory(root);
  const revoked=new Set(revocations);
  check(isRevisionId(owner) && isRevisionId(library) && [...revoked].every(isRevisionId));
  const receipts=new WeakMap<Receipt,Checkpoint>();
  function allowed(ticket:Ticket) {
    if (revocations.has(ticket.backup)) revoked.add(ticket.backup);
    check(ticket.owner===owner && ticket.library===library && !revoked.has(ticket.backup));
  }
  let head=initial===null?null:parseCheckpoint(initial);
  if (head) allowed(head.ticket);
  function next(ticket:Ticket) {
    allowed(ticket);
    check(ticket.generation===(head?.ticket.generation??0)+1 && ticket.backup!==head?.ticket.backup);
  }
  function current(expected:Checkpoint) {
    allowed(expected.ticket);
    check(head && canonical(head)===canonical(expected));
    files.rejectSuccessor(expected.ticket);
  }
  function read(pinned:Checkpoint) {
    const pair=files.read(pinned.ticket);
    matches(pair,pinned);
    return pair;
  }
  async function verify(pinned:Checkpoint,key:Buffer) {
    return recover(pinned.ticket,read(pinned),key,revoked);
  }
  return {
    revoke(id:string) {
      check(isRevisionId(id));
      revoked.add(id);
    },
    async stage(input:unknown,artifacts:unknown,key:Buffer):Promise<Receipt> {
      try {
        const ticket=parseTicket(input);
        next(ticket);
        const pair=snapshot(artifacts);
        const pinned=Object.freeze({ticket,packet:digest(pair.packet),manifest:digest(pair.manifest)});
        await recover(ticket,pair,key,revoked);
        next(ticket);
        files.stage(ticket,pair);
        await verify(pinned,key);
        next(ticket);
        read(pinned);
        const receipt=Object.freeze({ticket});
        receipts.set(receipt,pinned);
        return receipt;
      } catch { return reject(); }
    },
    async commit(receipt:Receipt,key:Buffer,beforeClaim?:()=>void):Promise<Checkpoint> {
      try {
        const pinned=receipts.get(receipt);
        check(pinned);
        receipts.delete(receipt);
        next(pinned.ticket);
        await verify(pinned,key);
        // No await between the final checks, exclusive slot and in-memory publication.
        next(pinned.ticket);
        beforeClaim?.();
        next(pinned.ticket);
        read(pinned);
        files.claim(pinned.ticket);
        head=pinned;
        return pinned;
      } catch { return reject(); }
    },
    async open(input:unknown,key:Buffer) {
      try {
        const pinned=parseCheckpoint(input);
        current(pinned);
        const value=await verify(pinned,key);
        current(pinned);
        read(pinned);
        return value;
      } catch { return reject(); }
    },
    // Recreate an independently anchored pair at a blank destination.
    async receive(source:string,input:unknown,key:Buffer) {
      try {
        const pinned=parseCheckpoint(input);
        current(pinned);
        const origin=artifactDirectory(source);
        origin.rejectSuccessor(pinned.ticket);
        const pair=origin.read(pinned.ticket);
        matches(pair,pinned);
        await recover(pinned.ticket,pair,key,revoked);
        current(pinned);
        origin.rejectSuccessor(pinned.ticket);
        files.stage(pinned.ticket,pair);
        const value=await verify(pinned,key);
        current(pinned);
        origin.rejectSuccessor(pinned.ticket);
        read(pinned);
        return {...value,artifactBytes:pair.packet.length+pair.manifest.length};
      } catch { return reject(); }
    },
  };
}
