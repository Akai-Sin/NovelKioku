export type EditorView={
  title:string; text:string; version:number; published:boolean; outdated:boolean;
  publication?:boolean;
  handle:string; choices:{handle:string; label:string; historical?:boolean}[];
};
export type EditorReply=
  | {state:"saved"|"unchanged";version:number;handle:string}
  | {state:"reference";text:string}
  | {state:"review";challenge:string;source:string;head:number}
  | {state:"published";sequence:number}
  | {state:"cancelled"|"sourceError"|"staleDraft"|"publicationUnknown"}
  | {state:"fork";handle:string}
  | {state:"conflict"|"retained"|"outdated"|"limit"|"mismatch"|"uncertain"|"unavailable"};
export type EditorAction=(handle:string,op:"save"|"auto"|"compare"|"fork"|"close"|"prepare"|"restore"|"confirm"|"cancel",text:string|null)=>Promise<EditorReply>;
export const idleMs=5000, intervalMs=30000, automaticBudget=3;

export function displayText(text:string) { return text.replace(/\r\n?/g,"\n"); }

// Textareas only expose LF. Preserve the exact prefix and suffix of each edit.
// New breaks in the replaced span use LF. Undo to the baseline restores it byte for byte.
export function applyEdit(exact:string,display:string,baseline:string) {
  if (display===displayText(baseline)) return baseline;
  const old=displayText(exact);
  if (old===display) return exact;
  if (old===exact) return display;
  let start=0,end=0;
  while(start<old.length && old[start]===display[start]) start++;
  while(end<Math.min(old.length,display.length)-start &&
    old[old.length-1-end]===display[display.length-1-end]) end++;
  let left=0,right=exact.length;
  for(let i=0;i<start;i++,left++) if(exact[left]==="\r" && exact[left+1]==="\n") left++;
  for(let i=0;i<end;i++,right--) if(exact[right-1]==="\n" && exact[right-2]==="\r") right--;
  return exact.slice(0,left)+display.slice(start,display.length-end)+exact.slice(right);
}