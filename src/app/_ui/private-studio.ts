import { applyEdit, automaticBudget, idleMs, intervalMs, type EditorView, type EditorAction } from "../../modules/studio/editor.ts";
import { boundedChapterByteLength } from "../../shared/revision-values.ts";

export function mountEditor(root:HTMLElement,view:EditorView,action:EditorAction) {
  function node<K extends keyof HTMLElementTagNameMap>(tag:K,text="",parent:HTMLElement=root) {
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  root.className="private-studio";
  const header=node("header");
  node("strong","NOVELKIOKU  /  STUDIO",header);
  const leave=node("button","Đóng",header);
  node("h1",view.title);
  const source=node("p",view.version?"Bản nháp · Phiên bản "+view.version:
    view.published?"Từ chương đã xuất bản":"Chương chưa xuất bản");
  const panel=node("section");
  const label=node("label","Bản dịch tiếng Việt",panel);
  const area=node("textarea","",panel);
  area.id=label.htmlFor="translation";
  area.spellcheck=false;
  area.autocomplete="off";
  area.setAttribute("autocorrect","off");
  area.setAttribute("autocapitalize","off");
  area.setAttribute("aria-describedby","size line-note");
  area.value=view.text;
  const size=node("small","",panel);
  size.id="size";
  node("small","Giữ xuống dòng cũ ngoài vùng sửa. Xuống dòng mới dùng LF.",panel).id="line-note";
  const controls=node("div","",panel);
  const save=node("button","Lưu bản nháp",controls);
  save.className="save";
  save.setAttribute("aria-keyshortcuts","Control+S Meta+S");
  const auto=node("button","Tự động lưu",controls);
  const retry=node("button","Đối soát lần lưu",controls);
  const fork=node("button","Tạo nháp riêng",controls);
  const status=node("p","",panel);
  status.setAttribute("role","status");
  status.setAttribute("aria-live","polite");
  const note=node("small","",panel);
  const compare=node("details");
  compare.hidden=!view.choices.length;
  node("summary","Đối chiếu chỉ đọc",compare);
  const options=node("div","",compare);
  const reference=node("pre","",compare);
  reference.tabIndex=0;
  reference.setAttribute("aria-live","polite");
  let exact=view.text,baseline:string|null=view.text,handle=view.handle;
  let timer=0,enabled=false,busy=false,closed=false,composing=false,reading=false;
  let budget=automaticBudget,last=-Infinity,edited=0;
  let frozen:string|null=null;
  let pause=view.outdated?"outdated":"";
  const messages:Record<string,string>={
    uncertain:"Chưa rõ kết quả. Đối soát lần lưu trước khi lưu tiếp.",
    conflict:"Có bản mới hơn. Nội dung của bạn vẫn ở đây, chưa được lưu.",
    retained:"Xung đột. Hệ thống đã giữ bản gửi riêng, chưa thay bản nháp chính.",
    outdated:"Chương đã thay đổi. Hãy xem lại trước khi tạo nháp riêng.",
    mismatch:"Yêu cầu lưu không khớp. Đã dừng ghi.",
    limit:"Đã chạm giới hạn lưu. Nội dung mới vẫn ở đây.",
    error:"Chưa thể tạo nháp riêng. Hãy thử lại.",
  };
  function dirty() { return exact!==baseline; }
  function render() {
    clearTimeout(timer);
    if (closed) return;
    const bytes=boundedChapterByteLength(exact);
    const invalid=bytes===null;
    size.textContent=invalid?"Văn bản không hợp lệ hoặc vượt 2 MiB":bytes.toLocaleString("vi-VN")+" / 2.097.152 byte";
    area.setAttribute("aria-invalid",String(invalid));
    const blocked=busy || reading || composing;
    save.disabled=blocked || !!pause || invalid || !dirty();
    auto.disabled=!!pause || !budget;
    auto.setAttribute("aria-pressed",String(enabled));
    retry.hidden=pause!=="uncertain";
    retry.disabled=blocked;
    fork.hidden=!["conflict","retained","outdated","error"].includes(pause);
    fork.disabled=blocked;
    note.textContent=(enabled?"Đang bật":"Đang tắt")+" · Còn "+budget+" lượt tự lưu · Nghỉ 5 giây, cách nhau ít nhất 30 giây.";
    status.textContent=busy?(frozen!==null && exact!==frozen?"Đang lưu bản trước · Có sửa đổi chưa lưu":"Đang xử lý…"):
      pause?(messages[pause]??"Đã dừng lưu")+(dirty()?" Có thay đổi chưa lưu.":""):
      invalid?"Kiểm tra văn bản trước khi lưu.":dirty()?"Có thay đổi chưa lưu":
      view.version?"Đã lưu bản nháp":"Chưa có thay đổi";
    if (enabled && !document.hidden && !save.disabled) {
      timer=window.setTimeout(()=>void send("auto"),Math.max(0,Math.max(edited+idleMs,last+intervalMs)-performance.now()));
    }
  }
  async function send(mode:"auto"|"save"|"retry") {
    if (closed || busy || reading || composing) return;
    if (mode==="retry") {
      if (pause!=="uncertain" || frozen===null) return;
    } else {
      if (save.disabled || (mode==="auto" && !enabled)) return;
      if (mode==="auto") {
        if (document.hidden) return;
        last=performance.now();
        if (--budget===0) enabled=false;
      }
      frozen=exact;
    }
    const submitted=frozen;
    busy=true; render();
    try {
      const reply=await action(handle,mode==="auto"?"auto":"save",submitted);
      if (closed) return;
      if (reply.state==="saved" || reply.state==="unchanged") {
        baseline=submitted;
        view.version=reply.version;
        handle=reply.handle;
        source.textContent="Bản nháp · Phiên bản "+reply.version;
        frozen=null; pause="";
        if (mode==="auto") last=performance.now();
      } else {
        pause=["conflict","retained","outdated","limit","mismatch"].includes(reply.state)?reply.state:"uncertain";
        if (pause!=="uncertain") frozen=null;
        enabled=false;
      }
    } catch { if (!closed) { pause="uncertain"; enabled=false; } }
    finally { busy=false; render(); }
  }
  area.oninput=()=>{
    exact=applyEdit(exact,area.value,baseline??exact);
    edited=performance.now();
    render();
  };
  area.addEventListener("compositionstart",()=>{ composing=true; render(); });
  area.addEventListener("compositionend",()=>{ composing=false; edited=performance.now(); render(); });
  area.onkeydown=e=>{
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="s") {
      e.preventDefault();
      if (!e.repeat && !e.isComposing) void send("save");
    }
  };
  auto.onclick=()=>{ enabled=!enabled; render(); };
  save.onclick=()=>{area.focus(); void send("save");};
  retry.onclick=()=>{area.focus(); void send("retry");};
  fork.onclick=async()=>{
    if (closed || busy || reading || !confirm("Giữ nội dung đang sửa trong nháp riêng dựa trên chương hiện tại? Bạn cần lưu lại.")) return;
    busy=true; render();
    try {
      const result=await action(handle,"fork",null);
      if (closed) return;
      if (result.state!=="fork") throw new Error();
      handle=result.handle; baseline=null; pause=""; view.version=0;
      source.textContent="Nháp riêng chưa lưu";
      area.focus();
    } catch { pause="error"; }
    finally { busy=false; render(); }
  };
  for (const item of view.choices) {
    node("button",item.label,options).onclick=async()=>{
      if (busy || closed || reading) return;
      reading=true; render(); reference.textContent="Đang mở…";
      try {
        const result=await action(item.handle,"compare",null);
        if (!closed) reference.textContent=result.state==="reference"?result.text||"Bản trống":"Không thể mở";
      } catch { if (!closed) reference.textContent="Không thể mở"; }
      finally { reading=false; render(); }
    };
  }
  function visibility() {
    if (document.hidden) enabled=false;
    render();
  }
  function warn(event:BeforeUnloadEvent) {
    if (!closed && (dirty() || busy || frozen!==null)) {event.preventDefault(); event.returnValue=true;}
  }
  function close() {
    if (closed) return;
    closed=true; clearTimeout(timer);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("beforeunload",warn);
    window.removeEventListener("pagehide",close);
    exact=area.value=reference.textContent=view.text="";
    baseline=frozen=null;
    root.replaceChildren();
    void action(handle,"close",null).catch(()=>undefined);
  }
  leave.onclick=()=>{
    if ((!dirty() && !busy && frozen===null) || confirm("Bỏ thay đổi chưa lưu? Lần lưu đang xử lý vẫn có thể hoàn tất.")) close();
  };
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("beforeunload",warn);
  window.addEventListener("pagehide",close);
  render(); area.focus();
  return close;
}