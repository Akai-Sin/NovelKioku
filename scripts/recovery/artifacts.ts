import { closeSync,constants,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,readSync,
  realpathSync,writeFileSync,type BigIntStats } from "node:fs";
import { dirname,isAbsolute,join,resolve } from "node:path";
import { check } from "./catalog.ts";
import { limits,parseTicket,type Artifacts,type Ticket } from "./archive.ts";

const windows=process.platform==="win32";
const flags=windows?0:constants.O_NOFOLLOW|constants.O_NONBLOCK;
const stat=(path:string)=>lstatSync(path,{bigint:true});

function same(a:BigIntStats,b:BigIntStats) {
  check(a.ino!==BigInt(0) && a.ino===b.ino && a.dev===b.dev);
}
function privateEntry(info:BigIntStats) {
  if (!windows) check(info.uid===BigInt(process.getuid?.()??-1) && (Number(info.mode)&0o077)===0);
}
function directory(path:string) {
  check(isAbsolute(path) && resolve(path)===path && realpathSync.native(path)===path);
  for (let part=path; ;part=dirname(part)) {
    const info=stat(part);
    check(info.isDirectory() && !info.isSymbolicLink());
    if (part===dirname(part)) break;
  }
  const info=stat(path);
  privateEntry(info);
  return info;
}
function regular(info:BigIntStats,limit:number) {
  privateEntry(info);
  check(info.isFile() && info.nlink===BigInt(1) && info.size>=BigInt(28) && info.size<=BigInt(limit));
}
function read(path:string,limit:number) {
  const entry=stat(path);
  regular(entry,limit);
  const fd=openSync(path,constants.O_RDONLY|flags);
  try {
    const before=fstatSync(fd,{bigint:true});
    same(entry,before);
    regular(before,limit);
    const bytes=Buffer.alloc(Number(before.size));
    let offset=0;
    while (offset<bytes.length) {
      const n=readSync(fd,bytes,offset,bytes.length-offset,offset);
      check(n>0);
      offset+=n;
    }
    check(readSync(fd,Buffer.alloc(1),0,1,offset)===0);
    for (const after of [fstatSync(fd,{bigint:true}),stat(path)]) {
      regular(after,limit);
      same(before,after);
      check(after.size===before.size && after.mtimeNs===before.mtimeNs && after.ctimeNs===before.ctimeNs);
    }
    return bytes;
  } finally { closeSync(fd); }
}
function write(path:string,bytes:Buffer) {
  const fd=openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|flags,0o600);
  try {
    writeFileSync(fd,bytes);
    fsyncSync(fd);
    const info=fstatSync(fd,{bigint:true});
    regular(info,bytes.length);
    check(info.size===BigInt(bytes.length));
    same(info,stat(path));
  } finally { closeSync(fd); }
}

// The root is a pre-provisioned, trusted operator directory. Never accept a file name.
export function artifactDirectory(root:string) {
  const original=directory(root);
  function verify() { same(original,directory(root)); }
  function location(ticket:Ticket) {
    verify();
    return join(root,parseTicket(ticket).backup);
  }
  return {
    stage(ticket:Ticket,pair:Artifacts) {
      const path=location(ticket);
      mkdirSync(path,{mode:0o700});
      const folder=directory(path);
      for (const part of ["manifest","packet"] as const) {
        verify();
        same(folder,directory(path));
        const bytes=pair[part];
        check(Buffer.isBuffer(bytes) && bytes.length>=28 && bytes.length<=limits[part]);
        write(join(path,part+".nkr"),bytes);
      }
    },
    read(ticket:Ticket):Artifacts {
      const path=location(ticket);
      const folder=directory(path);
      const packet=read(join(path,"packet.nkr"),limits.packet);
      const manifest=read(join(path,"manifest.nkr"),limits.manifest);
      same(folder,directory(path));
      verify();
      return {packet,manifest};
    },
    // Local evidence can veto a stale supervisor, never authenticate a successor.
    rejectSuccessor(ticket:Ticket) {
      verify();
      const slot=join(root,"claim-"+(parseTicket(ticket).generation+1));
      check(lstatSync(slot,{throwIfNoEntry:false})===undefined);
    },
    // A no-clobber claim only. Its existence is never evidence of a trusted head.
    claim(ticket:Ticket) {
      verify();
      mkdirSync(join(root,"claim-"+parseTicket(ticket).generation),{mode:0o700});
    },
  };
}
