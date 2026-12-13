import { searchCurrentChapter,type createChapterReader } from "../../src/infrastructure/server.ts";
import { findInVerifiedChapter } from "../../src/modules/search/chapter.ts";
import { resolveReaderLocator,type ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { check } from "./catalog.ts";

type Reader=ReturnType<typeof createChapterReader>;

export async function measureFind(reader:Reader,token:string,q:ChapterSelection,ownerId:string,
  revisionId:string,expected:string,stage:"RESTORED"|"FRESH"|"MAX") {
  const scope={...q,ownerId};
  // This setup read belongs to opening the reader, outside either sample.
  const open=await reader.read(token,q);
  check(open.state==="published" && open.text===expected && open.revisionId===revisionId);
  const term="dem";
  const n=5;
  for (const fresh of [false,true]) {
    const before=reader.usage(),ms:number[]=[],cpuUs:number[]=[];
    let size=0;
    for (let i=0;i<n;i++) {
      const cpu=process.cpuUsage(),start=performance.now();
      const result=fresh ? await searchCurrentChapter(reader,token,q,term) : findInVerifiedChapter(open,scope,term);
      const usage=process.cpuUsage(cpu);
      ms.push(Math.round((performance.now()-start)*100)/100);
      cpuUs.push(usage.user+usage.system);
      check(result.state==="searched" && result.revisionId===revisionId && !result.truncated &&
        result.matches.length===1 && result.matches[0]?.start===3 && result.matches[0].end===8 &&
        result.matches[0].mode==="folded" && result.ownerId===ownerId && result.chapterId===q.chapterId);
      size=Buffer.byteLength(JSON.stringify(result));
      check(size<=2048 && !("text" in result) && !("query" in result));
    }
    const after=reader.usage(),calls=fresh?n:0;
    const admissions=after.admissions-before.admissions,sql=after.sql.calls-before.sql.calls;
    const gets=after.objects.getAttempts-before.objects.getAttempts;
    const puts=after.objects.putAttempts-before.objects.putAttempts;
    const received=after.objects.receivedBytes-before.objects.receivedBytes;
    check(admissions===calls && sql===calls && gets===calls && puts===0 && received===calls*(open.byteLength+82));
    console.log("CHAPTER_FIND_"+stage+"_OK",JSON.stringify({fresh,n,bytes:open.byteLength,ms,cpuUs,admissions,
      sql,gets,puts,received,matches:1,responseBytes:size,rssMaxKiB:process.resourceUsage().maxRSS}));
  }
  const accents=await searchCurrentChapter(reader,token,q,"ắ");
  check(accents.state==="searched" && accents.revisionId===revisionId && accents.matches.length>0);
  const spans=stage==="RESTORED"?["ắ","à","a\u0306\u0301"]:["a\u0306\u0301"];
  const bytes=Buffer.from(expected);
  for (const [i,part] of spans.entries()) {
    const hit=accents.matches[i];
    check(hit && bytes.subarray(hit.start,hit.end).equals(Buffer.from(part)));
    for (const byteOffset of [hit.start,hit.end])
      check(resolveReaderLocator({...scope,revisionId,locatorVersion:1,byteOffset},open,scope).state==="current");
  }
  if (stage==="MAX") check(accents.truncated && accents.matches.length===20);
  else check(!accents.truncated && accents.matches.length===spans.length);
  const none=await searchCurrentChapter(reader,token,q,"Không có cụm này");
  check(none.state==="searched" && !none.matches.length && !none.truncated);
}
