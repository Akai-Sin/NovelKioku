import type { bookmarkControls } from "./bookmark-controls.ts";
import type { ProgressAction, ProgressView } from "../../modules/reader/progress.ts";

// An explicit user action is required for each check or write. No scroll listener.
export function readingProgress(article:HTMLElement,handle:string,act:ProgressAction,books?: (position:()=>number|null,resume:(index:number)=>void)=>ReturnType<typeof bookmarkControls>) {
  const panel=document.createElement("div");
  panel.className="save-location nk-action-row";
  const note=document.createElement("p");
  note.setAttribute("role","status");
  note.className="nk-muted nk-small";
  const make=(label:string,run:()=>void)=>{
    const b=document.createElement("button");
    b.type="button";
    b.className="nk-button nk-button-secondary";
    b.textContent=label;
    b.onclick=run;
    panel.append(b);
    return b;
  };
  let index=0;
  const length=article.textContent.length;
  const check=make("Kiểm tra vị trí",()=>void submit(null));
  const start=make("Đầu chương",()=>choose(0));
  const end=make("Cuối chương",()=>choose(length));
  function position() {
    const text=article.textContent;
    if(index<length && index>0 && /[\uDC00-\uDFFF]/.test(text.charAt(index))) {
      note.textContent="Hãy chọn đúng ranh giới ký tự.";
      return null;
    }
    return new TextEncoder().encode(text.slice(0,index)).length;
  }
  const save=make("Lưu vị trí",()=>{
    const mark=position();
    if(mark!==null) void submit(mark);
  });
  save.disabled=true;
  const messages:Record<ProgressView["state"],string>={
    current:"Đã trở lại vị trí đã lưu.",missing:"Chưa lưu vị trí. Chọn điểm đọc trong chương.",
    saved:"Đã lưu vị trí.",unchanged:"Vị trí không đổi.",outdated:"Chương đã thay đổi. Hãy mở lại.",
    older:"Vị trí thuộc phiên bản cũ. Chọn vị trí mới nếu muốn thay thế.",
    conflict:"Vị trí đã thay đổi. Hãy kiểm tra lại.",limit:"Đã đạt giới hạn lưu.",
    invalid:"Vị trí không hợp lệ.",unavailable:"Chưa xác nhận được. Hãy kiểm tra lại."
  };
  function choose(at:number) {
    index=at;
    note.textContent=at===0?"Đã chọn đầu chương.":at===length?"Đã chọn cuối chương.":"Đã chọn vị trí trong chương.";
  }
  function capture() {
    const selection=getSelection();
    if(selection?.focusNode && selection.focusNode===article.firstChild) choose(selection.focusOffset);
  }
  article.onpointerup=capture;
  // A resume button may move focus here before its activation key is released.
  article.onkeyup=event=>{
    if(event.key.startsWith("Arrow") || ["Home","End","PageUp","PageDown"].includes(event.key) ||
      ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="a")) capture();
  };
  function resume(at:number) {
    index=at;
    if(!article.firstChild) return;
      article.focus({preventScroll:true});
      const range=document.createRange();
      range.setStart(article.firstChild,index);
      range.collapse(true);
      const selection=getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      const rect=range.getBoundingClientRect();
      if(rect.height) window.scrollBy(0,rect.top-innerHeight/3);
  }
  async function submit(offset:number|null) {
    if(!panel.isConnected || check.disabled) return;
    check.disabled=save.disabled=start.disabled=end.disabled=true;
    note.textContent="Đang kiểm tra…";
    let reply:ProgressView;
    try { reply=await act(handle,offset); }
    catch { reply={state:"unavailable"}; }
    if(!panel.isConnected) return;
    check.disabled=start.disabled=end.disabled=false;
    save.disabled=!["missing","current","saved","unchanged","older"].includes(reply.state);
    save.textContent=reply.state==="older"?"Thay vị trí cũ":"Lưu vị trí";
    note.textContent=messages[reply.state];
    if(reply.state==="current" && article.firstChild) {
      index=reply.index;
      resume(index);
    } else (save.disabled?check:save).focus({preventScroll:true});
  }
  note.textContent="Kiểm tra vị trí trước khi lưu. Chọn điểm đọc bằng cách chạm hoặc chọn văn bản.";
  panel.append(note);
  if(books) panel.append(books(position,resume));
  return panel;
}
