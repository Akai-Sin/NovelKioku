import type { Shelf,ShelfTools } from "../../modules/library/view.ts";

type Context={kind:Shelf;visit:(kind:string,title:string,handle:string)=>void} |
  {article:HTMLElement;revision:string;reload:()=>void};

export function mountShelfSearch(parent:HTMLElement,tools:ShelfTools,context:Context,timeout:number) {
  const chapter="article" in context?context:null;
  const list="kind" in context?context:null;
  if (chapter?!tools.find:!tools.titles) return;
  const panel=document.createElement("details");
  panel.className="shelf-search nk-panel";
  const title=chapter?"Tìm trong chương":"Tìm trong thư viện";
  function add<K extends keyof HTMLElementTagNameMap>(to:HTMLElement,tag:K,text="") {
    const node=document.createElement(tag);
    node.textContent=text;
    to.append(node);
    return node;
  }
  add(panel,"summary",title);
  const form=add(panel,"form");
  form.autocomplete="off";
  form.setAttribute("role","search");
  form.setAttribute("aria-label",title);
  const label=add(form,"label",chapter?"Cụm từ trong chương":"Từ khóa tiêu đề");
  const input=add(label,"input");
  input.type="search";
  input.className="nk-input";
  input.spellcheck=false;
  input.autocomplete="off";
  input.setAttribute("autocorrect","off");
  input.setAttribute("autocapitalize","off");
  const kind=document.createElement("select");
  const local=document.createElement("input");
  local.type="checkbox";
  if (list) {
    add(form,"label","Loại tiêu đề").append(kind);
    for (const [key,name] of [["novel","Truyện"],["volume","Tập"],["chapter","Chương"]] as const)
      kind.add(new Option(name,key));
    kind.value=list.kind.slice(0,-1);
    if (list.kind!=="novels") {
      const scope=add(form,"label",list.kind==="volumes"?"Chỉ trong truyện này":"Chỉ trong tập này");
      scope.prepend(local);
      local.checked=true;
    }
  }
  const actions=add(form,"div");
  actions.className="nk-action-row";
  function button(to:HTMLElement,name:string,act:()=>void) {
    const b=add(to,"button",name);
    b.className="nk-button nk-button-secondary";
    b.type="button";
    b.onclick=()=>{if (b.isConnected) act();};
    return b;
  }
  const submit=add(actions,"button","Tìm");
  submit.type="submit";
  submit.className="nk-button nk-button-secondary";
  button(actions,chapter?"Tải lại chương":"Làm mới kết quả",()=>{
    if (chapter) chapter.reload();
    else void run(null);
  });
  add(form,"small",chapter?"Tìm trên bản đang mở. Tải lại để kiểm tra bản mới.":
    "Tối đa 128 ký tự. Làm mới để tìm lại từ đầu sau khi thư viện thay đổi.");
  const status=add(panel,"p");
  status.setAttribute("role","status");
  status.tabIndex=-1;
  const results=add(panel,"div");
  results.className="search-results";
  let version=0,pending=0;
  let timer:number|undefined;
  let releaseAnchor:(()=>void)|undefined;
  // Follow only a just-selected match. User navigation takes priority over reflow.
  function trackMatch(article:HTMLElement,range:Range) {
    releaseAnchor?.();
    const events=new AbortController();
    const {signal}=events;
    function stop() {
      events.abort();
      observer.disconnect();
      releaseAnchor=undefined;
    }
    function align() {
      const selection=getSelection();
      if(signal.aborted) return;
      if(!article.isConnected || document.activeElement!==article ||
        selection?.rangeCount!==1 || selection.getRangeAt(0)!==range) return stop();
      const rect=range.getBoundingClientRect();
      if(rect.height && (rect.bottom<=0 || rect.top>=innerHeight))
        window.scrollBy(0,rect.top-innerHeight/3);
    }
    const observer=new ResizeObserver(align);
    observer.observe(article);
    window.addEventListener("resize",align,{signal});
    article.addEventListener("blur",stop,{signal});
    for(const type of ["wheel","touchmove","pointerdown","keydown"])
      window.addEventListener(type,stop,{passive:true,signal});
    releaseAnchor=stop;
  }
  function clear() {
    releaseAnchor?.();
    version++;
    clearTimeout(timer);
    results.replaceChildren();
    status.textContent="";
    results.setAttribute("aria-busy","false");
    submit.disabled=false;
    if (chapter && getSelection()?.anchorNode===chapter.article.firstChild) getSelection()?.removeAllRanges();
  }
  function constrain() {
    for (const opt of kind.options)
      opt.disabled=local.checked && (opt.value==="novel" || (list?.kind==="chapters" && opt.value==="volume"));
    if (kind.selectedOptions[0]?.disabled) kind.value=list?.kind==="chapters"?"chapter":"volume";
    clear();
  }
  constrain();
  input.oninput=clear;
  local.onchange=kind.onchange=constrain;
  form.onsubmit=event=>{event.preventDefault();void run(null);};
  function message(note:string) {
    status.textContent=note;
    status.focus();
  }
  async function run(after:string|null) {
    if (!panel.isConnected) return;
    if (pending>=2 || (chapter && pending)) return message("Đang xử lý yêu cầu trước. Hãy thử lại sau.");
    clear();
    const request=version;
    const term=input.value;
    if (!term.trim() || term.length>256 || [...term].length>128) return message("Nhập từ khóa hợp lệ, tối đa 128 ký tự.");
    const current=()=>request===version && panel.isConnected;
    pending++;
    submit.disabled=true;
    results.setAttribute("aria-busy","true");
    status.textContent="Đang tìm…";
    timer=window.setTimeout(()=>{
      if (current()) {
        clear();
        message("Đã hết thời gian tìm. Hãy thử lại hoặc tải lại.");
      }
    },timeout);
    try {
      if (chapter && tools.find) {
        const reply=await tools.find(chapter.revision,term);
        if (!current()) return;
        if (reply.state!=="ready") return message({
          invalid:"Từ khóa không hợp lệ hoặc chưa được hỗ trợ.",unsupported:"Chương có ký tự chưa được hỗ trợ.",
          limit:"Chương vượt giới hạn xử lý.",stale:"Bản đang mở đã thay đổi. Hãy tải lại chương."
        }[reply.state]);
        if (reply.revision!==chapter.revision || reply.spans.length>20) throw new Error();
        const {spans,truncated}=reply;
        const article=chapter.article;
        const text=article.firstChild;
        let index=0;
        function select(at:number) {
          if (!current() || !text || text!==article.firstChild || !article.isConnected) return;
          const span=spans[at];
          if (!span) return;
          index=at;
          const r=document.createRange();
          r.setStart(text,span.start);
          r.setEnd(text,span.end);
          article.focus({preventScroll:true});
          const selection=getSelection();
          selection?.removeAllRanges();
          selection?.addRange(r);
          window.scrollBy(0,r.getBoundingClientRect().top-innerHeight/3);
          trackMatch(article,r);
          status.textContent="Vị trí "+(at+1)+" / "+spans.length+(truncated?" đang hiển thị · Hãy thu hẹp từ khóa.":"");
        }
        const count=reply.spans.length;
        if (!count) return message("Không tìm thấy trong chương này.");
        button(results,"Vị trí trước",()=>select((index+count-1)%count));
        button(results,"Vị trí sau",()=>select((index+1)%count));
        button(results,"Đến vị trí",()=>select(index));
        return message(reply.truncated?"Chỉ hiện 20 vị trí đầu. Hãy thu hẹp từ khóa.":"Tìm thấy "+count+" vị trí.");
      }
      if (list && tools.titles) {
        const category=kind.value;
        const page=await tools.titles(category,term,local.checked,after);
        if (!current()) return;
        if (page.state==="error") throw new Error();
        if (page.state==="invalid") return message("Từ khóa hoặc trang không hợp lệ. Hãy kiểm tra và tìm lại.");
        if (page.state!=="ready") return message("Phạm vi không khả dụng hoặc vượt giới hạn. Hãy chọn phạm vi nhỏ hơn.");
        if (page.items.length>20) throw new Error();
        for (const {title,open} of page.items) {
          if (open) button(results,title,()=>list.visit(category,title,open));
          else add(results,"span",title);
        }
        if (page.next) button(results,"Kết quả tiếp theo",()=>void run(page.next));
        message(!page.items.length?"Không có kết quả.":page.items.length+" kết quả trên trang · "+(page.next?"Còn trang sau":"Trang cuối"));
      }
    } catch {
      if (current()) message("Không thể tìm. Hãy thử lại.");
    } finally {
      pending--;
      if (current()) {
        clearTimeout(timer);
        submit.disabled=false;
        results.setAttribute("aria-busy","false");
      }
    }
  }
  parent.append(panel);
  return ()=>{clear();input.value="";panel.remove();};
}
