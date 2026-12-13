import { boundedChapterByteLength, MAX_CHAPTER_BYTES } from "../../shared/revision-values.ts";

export const maxEntries=16, maxTerm=64, maxChanges=4096;
export type Operation="spaces"|"breaks"|"term";
export type Term=Readonly<{from:string;to:string}>;
export type Preview=Readonly<{
  original:string; start:number; end:number; result:string; count:number; bytes:number;
  examples:readonly string[];
}>;

function validTerm(s:unknown):s is string {
  return typeof s==="string" && s.length>0 && s.length<=maxTerm && s.isWellFormed() &&
    s.trim()===s && !/[\r\n\t\u2028\u2029\ufeff]/u.test(s) && !s.includes("\0");
}
export function terminology() {
  const entries=new Map<string,Term>();
  return {
    add(from:unknown,to:unknown) {
      if (!validTerm(from) || !validTerm(to) || from===to) return "invalid";
      const prior=entries.get(from);
      if (prior) return prior.to===to?"duplicate":"conflict";
      if (entries.size>=maxEntries) return "full";
      entries.set(from,Object.freeze({from,to}));
      return "added";
    },
    get:(from:string)=>entries.get(from),
    remove:(from:string)=>entries.delete(from),
    clear:()=>entries.clear(),
  };
}

// Map a textarea UTF-16 boundary back to exact text without splitting CRLF or a scalar.
function offset(text:string,index:number) {
  if (!Number.isSafeInteger(index) || index<0 || index>text.length) throw new Error("SELECTION");
  let i=0;
  for(let n=0;n<index;n++,i++) if (text[i]==="\r" && text[i+1]==="\n") i++;
  if (i>text.length || /[\uDC00-\uDFFF]/.test(text.charAt(i))) throw new Error("SELECTION");
  return i;
}
function snippet(value:string) {
  const stop=/[\uDC00-\uDFFF]/.test(value.charAt(64))?63:64;
  return value.slice(0,stop).replaceAll(" ","·").replaceAll("\r","␍").replaceAll("\n","␊")+
    (value.length>stop?"…":"");
}

export function previewTransform(original:string,start:number,end:number,op:Operation,from?:string,to?:string):Preview {
  const initial=boundedChapterByteLength(original);
  if (initial===null) throw new Error("SIZE");
  if (start>end) throw new Error("SELECTION");
  const left=offset(original,start),right=offset(original,end);
  const begin=left===right?0:left,limit=left===right?original.length:right;
  const parts:string[]=[],examples:string[]=[];
  let cursor=0,count=0,bytes=initial;
  function replace(at:number,after:number,value:string,delta:number) {
    if (++count>maxChanges) throw new Error("MATCH_LIMIT");
    bytes+=delta;
    if (bytes>MAX_CHAPTER_BYTES) throw new Error("SIZE");
    if (examples.length<3) examples.push(snippet(original.slice(at,after))+" → "+snippet(value));
    parts.push(original.slice(cursor,at),value);
    cursor=after;
  }
  if (op==="term") {
    if (!validTerm(from) || !validTerm(to) || from===to) throw new Error("TERM");
    const encoder=new TextEncoder();
    const delta=encoder.encode(to).length-encoder.encode(from).length;
    for (let i=begin;i<=limit-from.length;) {
      const at=original.indexOf(from,i);
      if (at<0 || at+from.length>limit) break;
      i=at+from.length;
      replace(at,i,to,delta);
    }
  } else {
    if ((op!=="spaces" && op!=="breaks") || from!==undefined || to!==undefined) throw new Error("OPERATION");
    for (let i=begin;i<limit;) {
      const at=i;
      if (op==="spaces" && original[i]===" ") {
        while (i<limit && original[i]===" ") i++;
        if (i-at>1) replace(at,i," ",1-(i-at));
      } else if (op==="breaks" && (original[i]==="\r" || original[i]==="\n")) {
        let lines=0,keep=at;
        while (i<limit && (original[i]==="\r" || original[i]==="\n")) {
          i+=original[i]==="\r" && original[i+1]==="\n"?2:1;
          if (++lines===2) keep=i;
        }
        if (lines>2) replace(at,i,original.slice(at,keep),keep-i);
      } else i++;
    }
  }
  const result=count?parts.concat(original.slice(cursor)).join(""):original;
  return {original,start,end,result,count,bytes,examples};
}