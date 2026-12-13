import { maxEntries,maxTerm,previewTransform,terminology,type Operation,type Preview } from "../../modules/studio/formatting.ts";
import { displayText } from "../../modules/studio/editor.ts";

export function formatTools(panel:HTMLElement,area:HTMLTextAreaElement,get:()=>string,
  change:(value:string)=>void,refresh:()=>void) {
  const entries=terminology();
  let review:Preview|null=null,undoText:string|null=null,disposed=false;
  function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text="") {
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  const box=add(panel,"fieldset");
  box.className="studio-format";
  add(box,"legend","Định dạng và thuật ngữ");
  const toggle=add(box,"button","Công cụ tiếng Việt");
  const body=add(box,"section");
  body.id="format-body";
  body.hidden=true;
  toggle.setAttribute("aria-controls",body.id);
  toggle.setAttribute("aria-expanded","false");
  add(body,"small","Bôi đen để giới hạn vùng sửa. Nếu không chọn, thao tác áp dụng cho cả chương.");
  const row=add(body,"div");
  const spaces=add(row,"button","Gộp khoảng trắng");
  const breaks=add(row,"button","Giữ tối đa một dòng trống");
  add(body,"strong","Thuật ngữ tiếng Việt trong phiên");
  add(body,"small","Tối đa "+maxEntries+" cặp, mất khi đóng. Khớp cả trong từ, phân biệt hoa thường và dấu. Không thay chồng lấn.");
  function field(id:string,label:string) {
    add(body,"label",label).htmlFor=id;
    const el=add(body,"input");
    el.id=id;
    el.autocomplete="off";
    el.spellcheck=false;
    el.setAttribute("autocorrect","off");
    el.setAttribute("autocapitalize","off");
    el.maxLength=maxTerm;
    return el;
  }
  const from=field("term-from","Cách viết cần tìm");
  const to=field("term-to","Cách viết ưu tiên");
  const insert=add(body,"button","Thêm cặp từ");
  add(body,"label","Cặp từ được chọn").htmlFor="term-choice";
  const select=add(body,"select");
  select.id="term-choice";
  const actions=add(body,"div");
  const term=add(actions,"button","Xem trước thay từ");
  const remove=add(actions,"button","Xóa cặp từ");
  const message=add(body,"p");
  message.setAttribute("aria-live","polite");
  message.tabIndex=-1;
  const sample=add(body,"p");
  sample.className="format-sample";
  const buttons=add(body,"div");
  const apply=add(buttons,"button","Áp dụng thay đổi");
  const cancel=add(buttons,"button","Hủy xem trước");
  const undo=add(buttons,"button","Hoàn tác định dạng");
  function sync() {
    select.disabled=remove.disabled=term.disabled=!select.length;
    apply.hidden=cancel.hidden=sample.hidden=!review;
    undo.disabled=!!review || undoText===null;
  }
  function clear(note:string) {
    review=null;
    message.textContent=note;
    sample.textContent="";
    sync();
  }
  function invalidate() {
    if (review) {clear("Bản xem trước đã hết hiệu lực."); refresh();}
  }
  toggle.onclick=()=>{
    body.hidden=!body.hidden;
    toggle.setAttribute("aria-expanded",String(!body.hidden));
    if (body.hidden) invalidate();
  };
  from.oninput=to.oninput=select.onchange=invalidate;
  insert.onclick=()=>{
    invalidate();
    const result=entries.add(from.value,to.value);
    if (result==="added") {
      const option=add(select,"option",from.value+" → "+to.value);
      option.value=from.value;
      option.selected=true;
      from.value=to.value="";
    }
    clear({added:"Đã thêm vào phiên.",invalid:"Nhập hai cách viết khác nhau, không để trống hoặc thừa khoảng trắng ở hai đầu.",
      conflict:"Cách viết này đã có từ ưu tiên khác.",duplicate:"Cặp từ đã có trong phiên.",full:"Đã đủ 16 cặp từ."}[result]);
  };
  remove.onclick=()=>{
    invalidate();
    if (entries.remove(select.value)) select.remove(select.selectedIndex);
    clear("Đã xóa khỏi phiên.");
  };
  function preview(op:Operation) {
    if (disposed || box.disabled) return;
    clear("");
    const pair=op==="term"?entries.get(select.value):undefined;
    try {
      const current=previewTransform(get(),area.selectionStart,area.selectionEnd,op,pair?.from,pair?.to);
      if (!current.count) clear("Không có thay đổi.");
      else {
        review=current;
        message.textContent=(current.start===current.end?"Cả chương":"Vùng chọn")+" · "+current.count+
          " thay đổi · "+current.bytes+" byte sau khi áp dụng. Hiển thị tối đa 3 ví dụ.";
        sample.textContent=current.examples.join("\n");
      }
    } catch (e) {
      clear(e instanceof Error && e.message==="MATCH_LIMIT"?"Quá 4.096 thay đổi. Hãy chọn đoạn ngắn hơn.":
        "Kiểm tra vùng chọn và giới hạn 2 MiB.");
    }
    sync(); refresh(); message.focus();
  }
  spaces.onclick=()=>preview("spaces");
  breaks.onclick=()=>preview("breaks");
  term.onclick=()=>preview("term");
  const matches=()=>review && review.original===get() && review.start===area.selectionStart &&
    review.end===area.selectionEnd && area.value===displayText(review.original);
  function selection() { if (review && !matches()) invalidate(); }
  area.addEventListener("selectionchange",selection);
  function setExact(value:string,note:string) {
    clear(note);
    area.value=displayText(value);
    change(value);
    area.focus();
  }
  apply.onclick=()=>{
    if (disposed || box.disabled || !review) return;
    if (!matches()) {invalidate();return;}
    undoText=review.original;
    setExact(review.result,"Đã áp dụng vào văn bản đang sửa.");
  };
  cancel.onclick=()=>{clear("Đã hủy xem trước.");refresh();area.focus();};
  undo.onclick=()=>{
    if (disposed || box.disabled || review || undoText===null) return;
    const value=undoText;
    undoText=null;
    setExact(value,"Đã hoàn tác định dạng.");
  };
  sync();
  return {
    reviewing:()=>!!review,
    lock(blocked:boolean,done:boolean) {box.disabled=blocked;box.hidden=done;},
    edited() {undoText=null;clear(review?"Bản xem trước đã hết hiệu lực.":"");},
    invalidate,
    dispose() {
      disposed=true;
      area.removeEventListener("selectionchange",selection);
      clear("");undoText=null;entries.clear();
      from.value=to.value="";
      select.replaceChildren();
      box.remove();
    },
  };
}