import { parseReaderResult, scalarBytes, type ReaderResult, type ReaderScope } from "../../shared/reader-values.ts";
import { MAX_SEARCH_PAGE, parseSearchTerm } from "./contracts.ts";
import { supportedSearchText } from "./repertoire.ts";

const mark=/^\p{M}/u;
const maxMarks=32;
const invalid=()=>new Error("INVALID_CHAPTER_FIND");
type Match={readonly start:number;readonly end:number;readonly mode:"exact"|"preserving"|"folded"};
type Unit={raw:string;lower:string;fold:string};
type Published=ReaderScope & {revisionId:string};
export type ChapterFind =
  | (ReaderScope & {state:"unavailable"|"unpublished"})
  | (Published & {state:"empty"|"unsupported"|"limit"})
  | (Published & {state:"searched";matches:readonly Match[];truncated:boolean});

// One scalar and its following marks form a unit. No joining across units,
// even for contextual casing or scripts with multi-starter compositions.
function compareUnit(raw:string):Unit {
  const lower=raw.length===1 && raw.charCodeAt(0)<128 ? raw.toLowerCase()
    : raw.normalize("NFC").toLowerCase().normalize("NFC");
  const fold=lower.length===1 && lower.charCodeAt(0)<128 ? lower :
    lower.normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d").normalize("NFC");
  return {raw,lower,fold};
}

function scan(text:string,visit:(raw:string,start:number,end:number)=>void) {
  let start=0,end=0,marks=0,raw="";
  for (const scalar of text) {
    if (mark.test(scalar)) {
      if (++marks>maxMarks) return false;
    } else {
      if (raw) visit(raw,start,end);
      raw="";
      marks=0;
      start=end;
    }
    raw+=scalar;
    end+=scalarBytes(scalar);
  }
  if (raw) visit(raw,start,end);
  return true;
}

export function parseChapterTerm(value:unknown) {
  const term=parseSearchTerm(value);
  if (mark.test(term) || !scan(term,()=>{})) throw invalid();
  return term;
}

// Internal only. The trusted caller must use its own admitted ReaderResult and
// scope from the same still-open session. Shape validation cannot prove admission.
export function findInVerifiedChapter(open:ReaderResult,scope:ReaderScope,input:unknown):ChapterFind {
  const term=parseChapterTerm(input);
  const chapter=parseReaderResult(open,scope);
  const {ownerId,novelId,volumeId,chapterId}=chapter;
  const ids={ownerId,novelId,volumeId,chapterId};
  if (chapter.state!=="published") return {...ids,state:chapter.state};
  const binding={...ids,revisionId:chapter.revisionId};
  if (!chapter.byteLength) return {...binding,state:"empty"};
  if (!supportedSearchText(chapter.text)) return {...binding,state:"unsupported"};

  const pattern:Unit[]=[];
  scan(term,raw=>pattern.push(compareUnit(raw)));
  const n=pattern.length;
  // Failure function for a streaming KMP over folded units, including overlaps.
  const back=new Uint16Array(n);
  for (let i=1,k=0;i<n;i++) {
    while (k && pattern[k]?.fold!==pattern[i]?.fold) k=back[k-1]??0;
    if (pattern[k]?.fold===pattern[i]?.fold) k++;
    back[i]=k;
  }
  const ring:{unit:Unit;start:number}[]=[];
  const matches:Match[]=[];
  let cursor=0,k=0,truncated=false;
  const complete=scan(chapter.text,(raw,start,end)=>{
    // Continue checking the tail for excessive mark runs even after truncation.
    if (truncated) return;
    const unit=compareUnit(raw);
    ring[cursor]={unit,start};
    cursor=(cursor+1)%n;
    while (k && pattern[k]?.fold!==unit.fold) k=back[k-1]??0;
    if (pattern[k]?.fold===unit.fold) k++;
    if (k!==n) return;
    k=back[n-1]??0;
    if (matches.length===MAX_SEARCH_PAGE) {truncated=true;return;}
    const first=ring[cursor];
    if (!first) throw invalid();
    const same=(key:"raw"|"lower")=>pattern.every((p,i)=>p[key]===ring[(cursor+i)%n]?.unit[key]);
    matches.push({start:first.start,end,mode:same("raw")?"exact":same("lower")?"preserving":"folded"});
  });
  if (!complete) return {...binding,state:"limit"};
  const result={...binding,state:"searched",matches,truncated} as const;
  if (new TextEncoder().encode(JSON.stringify(result)).length>2048) return {...binding,state:"limit"};
  return result;
}
