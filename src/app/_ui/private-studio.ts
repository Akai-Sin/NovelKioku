import { formatTools } from "./studio-format.ts";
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
  const network=node("p");
  network.setAttribute("aria-live","polite");
  // The host just admitted this view. A stale OS hint must not veto initial access.
  let offline=false;
  function connection(event:Event) {
    offline=event.type==="offline";
    enabled=false;
    network.textContent=!offline?"Hãy kiểm tra và lưu thủ công. Tự lưu vẫn tắt.":
      "Mất kết nối. Thay đổi chỉ còn trong bộ nhớ, có thể mất khi đóng hoặc hết phiên.";
    render();
  }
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
  node("small","Giữ nguyên ngắt dòng ngoài vùng sửa. Dòng mới dùng LF.",panel).id="line-note";
  const controls=node("div","",panel);
  const save=node("button","Lưu bản nháp",controls);
  save.className="save";
  save.setAttribute("aria-keyshortcuts","Control+S Meta+S");
  const auto=node("button","Tự động lưu",controls);
  const retry=node("button","Đối soát lần lưu",controls);
  const fork=node("button","Tạo nháp riêng",controls);
  const publish=node("button","Xuất bản bản nháp",controls);
  publish.hidden=!view.publication;
  const review=node("section","",panel);
  review.className="studio-publish";
  review.hidden=true;
  const question=node("p","",review);
  question.id="publication-question";
  const confirmButton=node("button","Xác nhận xuất bản",review);
  confirmButton.setAttribute("aria-describedby",question.id);
  const cancel=node("button","Hủy",review);
  const restoreButtons:HTMLButtonElement[]=[];
  let challenge="",complete=false;
  const status=node("p","",panel);
  status.tabIndex=-1;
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
    headChanged:"Chương đã thay đổi. Hãy đóng và mở lại để kiểm tra.",
    publicationLimit:"Không đủ dung lượng xuất bản. Bản nguồn vẫn được giữ.",
    publicationUnknown:"Chưa rõ kết quả xuất bản. Chỉ đối soát yêu cầu này.",
    staleDraft:"Có bản nháp mới hơn. Hãy đóng và mở lại để kiểm tra.",
    sourceError:"Không xác minh được bản nguồn. Hãy đóng và mở lại.",
    uncertain:"Chưa rõ kết quả. Đối soát lần lưu trước khi lưu tiếp.",
    conflict:"Có bản mới hơn. Hãy đối chiếu trước khi tạo nháp riêng.",
    retained:"Xung đột. Hệ thống đã giữ bản gửi riêng, chưa thay bản nháp chính.",
    outdated:"Chương đã thay đổi. Hãy xem lại trước khi tạo nháp riêng.",
    mismatch:"Yêu cầu lưu không khớp. Đã dừng ghi.",
    limit:"Đã chạm giới hạn lưu. Nội dung mới vẫn ở đây.",
    error:"Chưa thể tạo nháp riêng. Hãy thử lại.",
  };
  const tools=formatTools(panel,area,()=>exact,value=>{
    exact=value; edited=performance.now(); render();
  },()=>{
    edited=performance.now();
    render();
  });
  function dirty() { return exact!==baseline; }
  function render() {
    clearTimeout(timer);
    if (closed) return;
    const bytes=boundedChapterByteLength(exact);
    const invalid=bytes===null;
    size.textContent=invalid?"Văn bản không hợp lệ hoặc vượt 2 MiB":bytes.toLocaleString("vi-VN")+" / 2.097.152 byte";
    area.setAttribute("aria-invalid",String(invalid));
    const locked=busy || reading || composing || !!challenge || complete;
    tools.lock(locked || !!pause || invalid,complete);
    const blocked=offline || locked || tools.reviewing();
    area.readOnly=!!challenge || complete || (busy && frozen===null);
    publish.disabled=blocked || dirty() || !view.version || !!pause;
    for (const button of restoreButtons) button.disabled=blocked || dirty() || !!pause;
    options.inert=offline;
    confirmButton.disabled=offline || busy;
    cancel.disabled=offline || busy || pause==="publicationUnknown";
    if (complete) {
      controls.hidden=compare.hidden=review.hidden=true;
      return;
    }
    save.disabled=blocked || !!pause || invalid || !dirty();
    auto.disabled=offline || !!pause || !budget || !!challenge || tools.reviewing();
    auto.setAttribute("aria-pressed",String(enabled));
    retry.hidden=pause!=="uncertain";
    retry.disabled=blocked;
    fork.hidden=!["conflict","retained","outdated","error"].includes(pause);
    fork.disabled=blocked;
    note.textContent=(enabled?"Đang bật":"Đang tắt")+" · Còn "+budget+" lượt tự lưu · Nghỉ 5 giây, cách nhau ít nhất 30 giây.";
    status.dataset.tone=complete?"ready":pause || invalid?"attention":busy || dirty()?"pending":"ready";
    status.textContent=busy?(frozen!==null && exact!==frozen?"Đang lưu bản trước · Có sửa đổi chưa lưu":"Đang xử lý…"):
      pause?(messages[pause]??"Đã dừng lưu")+(dirty()?" Có thay đổi chưa lưu.":""):
      invalid?"Kiểm tra văn bản trước khi lưu.":dirty()?"Có thay đổi chưa lưu":
      view.version?"Đã lưu bản nháp":"Chưa có thay đổi";
    if (enabled && !document.hidden && !save.disabled) {
      timer=window.setTimeout(()=>void send("auto"),Math.max(0,Math.max(edited+idleMs,last+intervalMs)-performance.now()));
    }
  }
  async function send(mode:"auto"|"save"|"retry") {
    if (offline || closed || busy || reading || composing || challenge || complete || tools.reviewing()) return;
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
    tools.edited();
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
    if (offline || closed || busy || reading || !confirm("Giữ nội dung đang sửa trong nháp riêng dựa trên chương hiện tại? Bạn cần lưu lại.")) return;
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
  async function prepare(key:string,op:"prepare"|"restore") {
    if (offline || closed || busy || reading || composing || tools.reviewing() || dirty() || pause || challenge || complete) return;
    enabled=false; busy=true; area.readOnly=true; render();
    try {
      const result=await action(key,op,null);
      if (closed) return;
      if (result.state!=="review") throw new Error();
      challenge=result.challenge;
      const parent=result.head?"bản hiện tại "+result.head:"chương chưa xuất bản";
      question.textContent=result.source+" → phiên bản mới từ "+parent+
        ". Giữ nguyên lịch sử và bản nháp. Lần lưu sau khi kiểm tra không đổi nguồn đã chọn.";
      review.hidden=false;
    } catch { pause="sourceError"; }
    finally {
      busy=false; render();
      if (!closed) (challenge?cancel:status).focus();
    }
  }
  publish.onclick=()=>void prepare(handle,"prepare");
  cancel.onclick=async()=>{
    if (offline || busy || closed || !challenge || pause==="publicationUnknown") return;
    busy=true; render();
    try {
      const reply=await action(challenge,"cancel",null);
      if (reply.state!=="cancelled") throw new Error();
    } catch { pause="sourceError"; }
    finally { busy=false; challenge=""; review.hidden=true; render(); if (!closed) area.focus(); }
  };
  confirmButton.onclick=async()=>{
    if (offline || busy || closed || !challenge || complete) return;
    enabled=false; busy=true; render();
    try {
      const reply=await action(challenge,"confirm",null);
      if (closed) return;
      if (reply.state==="published") {
        complete=true; challenge=""; pause="";
        status.textContent="Đã xuất bản phiên bản "+reply.sequence+". Đóng và mở lại để xem chương hiện tại.";
      } else if (["outdated","limit","mismatch","sourceError","staleDraft"].includes(reply.state)) {
        challenge=""; review.hidden=true; pause=reply.state;
        if (pause==="outdated") pause="headChanged";
        if (pause==="limit") pause="publicationLimit";
      } else pause="publicationUnknown";
    } catch { if (!closed) pause="publicationUnknown"; }
    finally {
      busy=false; render();
      if (!closed && challenge) {
        confirmButton.textContent="Đối soát xuất bản";
        confirmButton.focus();
      } else if (!closed) status.focus();
    }
  };
  for (const item of view.choices) {
    node("button",item.label,options).onclick=async()=>{
      if (offline || busy || closed || reading || challenge || complete || tools.reviewing()) return;
      reading=true; render(); reference.textContent="Đang mở…";
      try {
        const result=await action(item.handle,"compare",null);
        if (!closed) reference.textContent=result.state==="reference"?result.text||"Bản trống":"Không thể mở";
      } catch { if (!closed) reference.textContent="Không thể mở"; }
      finally { reading=false; render(); }
    };
    if (view.publication && item.historical) {
      const restore=node("button","Khôi phục thành bản mới · "+item.label,options);
      restore.onclick=()=>void prepare(item.handle,"restore");
      restoreButtons.push(restore);
    }
  }
  function visibility() {
    if (document.hidden) {enabled=false;tools.invalidate();}
    render();
  }
  function warn(event:BeforeUnloadEvent) {
    if (!closed && (dirty() || busy || frozen!==null || !!challenge)) {event.preventDefault(); event.returnValue=true;}
  }
  function close() {
    if (closed) return;
    closed=true; clearTimeout(timer);
    document.removeEventListener("visibilitychange",visibility);
    window.removeEventListener("beforeunload",warn);
    window.removeEventListener("pagehide",close);
    window.removeEventListener("offline",connection);
    window.removeEventListener("online",connection);
    tools.dispose();
    exact=area.value=reference.textContent=view.text="";
    baseline=frozen=null;
    root.replaceChildren();
    void action(handle,"close",null).catch(()=>undefined);
  }
  leave.onclick=()=>{
    if ((!dirty() && !busy && frozen===null && !challenge) || confirm("Bỏ thay đổi chưa lưu? Lần lưu đang xử lý vẫn có thể hoàn tất.")) close();
  };
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("beforeunload",warn);
  window.addEventListener("pagehide",close);
  window.addEventListener("offline",connection);
  window.addEventListener("online",connection);
  render(); area.focus();
  return close;
}