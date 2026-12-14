import { randomBytes,createHash,timingSafeEqual } from "node:crypto";
import { constants as c,gzipSync,gunzipSync,zstdCompressSync,zstdDecompressSync } from "node:zlib";
import { MAX_CHAPTER_BYTES } from "../../src/shared/revision-values.ts";

// Local benchmark only. No application reader or writer accepts this framing.
export const codecs=["raw","gzip","zstd"] as const;
export type Codec=typeof codecs[number];
const maxPacked=MAX_CHAPTER_BYTES+65536;
const chunkSize=16384;
const {subtle}=globalThis.crypto;
function check(ok:boolean) {
  if(!ok) throw new Error("INVALID_SAMPLE");
}
function size(n:number) {
  check(Number.isSafeInteger(n) && n>=0 && n<=MAX_CHAPTER_BYTES);
}

export function pack(codec:Codec,input:Buffer) {
  size(input.length);
  const options={chunkSize,maxOutputLength:maxPacked};
  switch(codec) {
    case "raw": return Buffer.from(input);
    case "gzip": return gzipSync(input,{...options,level:6,windowBits:15,memLevel:8});
    case "zstd": return zstdCompressSync(input,{...options,params:{
      [c.ZSTD_c_compressionLevel]:3,[c.ZSTD_c_checksumFlag]:1,[c.ZSTD_c_windowLog]:21}});
    default: throw new Error("INVALID_CODEC");
  }
}

// Test primitive for bounded decoder cases. The integrated path authenticates first.
export function unpack(codec:Codec,input:Buffer,length:number) {
  size(length);
  check(input.length<=maxPacked);
  const options={chunkSize,maxOutputLength:Math.max(1,length)};
  let result:Buffer;
  switch(codec) {
    case "raw": check(input.length===length);result=Buffer.from(input);break;
    case "gzip": result=gunzipSync(input,options);break;
    case "zstd": result=zstdDecompressSync(input,{...options,params:{[c.ZSTD_d_windowLogMax]:21}});break;
    default: throw new Error("INVALID_CODEC");
  }
  check(result.length===length);
  return result;
}

export function utf8(bytes:Buffer) {
  return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
}

export const checksum=(bytes:Buffer)=>createHash("sha256").update(bytes).digest();

export async function experiment() {
  const wrapping=await subtle.generateKey({name:"AES-KW",length:256},false,["wrapKey","unwrapKey"]);
  const aad=(scope:string,header:Buffer)=>Buffer.concat([Buffer.from("bench/v1\0"+scope+"\0"),header]);
  return {
    async seal(codec:Codec,scope:string,plainLength:number,packed:Buffer) {
      size(plainLength);
      check(codecs.includes(codec) && packed.length<=maxPacked);
      const dek=await subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt"]);
      const wrapped=await subtle.wrapKey("raw",dek,wrapping,"AES-KW");
      const iv=randomBytes(12);
      const header=Buffer.alloc(66);
      header.write("TEST1");
      header[5]=codecs.indexOf(codec);
      header.writeUInt32BE(plainLength,6);
      header.writeUInt32BE(packed.length,10);
      iv.copy(header,14);
      Buffer.from(wrapped).copy(header,26);
      const data=await subtle.encrypt({name:"AES-GCM",tagLength:128,iv,additionalData:aad(scope,header)},
        dek,new Uint8Array(packed));
      const body=Buffer.concat([header,Buffer.from(data)]);
      return {body,hash:checksum(body)};
    },
    async open(scope:string,body:Buffer,hash:Buffer) {
      check(body.length>=82 && body.length<=maxPacked+82);
      const copy=Buffer.from(body);
      check(hash.length===32 && timingSafeEqual(checksum(copy),hash) && copy.toString("latin1",0,5)==="TEST1");
      const codec=codecs[copy.readUInt8(5)];
      const length=copy.readUInt32BE(6);
      size(length);
      if(!codec || copy.readUInt32BE(10)!==copy.length-82) throw new Error("INVALID_SAMPLE");
      const key=await subtle.unwrapKey("raw",copy.subarray(26,66),wrapping,"AES-KW","AES-GCM",false,["decrypt"]);
      const packed=await subtle.decrypt({name:"AES-GCM",tagLength:128,iv:copy.subarray(14,26),
        additionalData:aad(scope,copy.subarray(0,66))},key,copy.subarray(66));
      const start=performance.now();
      const bytes=unpack(codec,Buffer.from(packed),length);
      const decodeMs=performance.now()-start;
      return {bytes,text:utf8(bytes),decodeMs};
    },
  };
}
