import type { mountShelfSearch } from "./shelf-search.ts";
import type { ShelfTools, Listing, LoadListing, ReadChapter, Shelf } from "../../modules/library/view.ts";

type Frame = { handle:string|null; heading:string; kind:Shelf; page:number; returnIndex:number };
const labels = { novels:"Truyện", volumes:"Tập", chapters:"Chương" };
const empty = { novels:"Thư viện chưa có truyện.", volumes:"Truyện chưa có tập.", chapters:"Tập chưa có chương." };

function element<K extends keyof HTMLElementTagNameMap>(tag:K, css:string, text="") {
  const node = document.createElement(tag);
  node.className = css;
  node.textContent = text;
  return node;
}
function button(label:string, action:()=>void) {
  const node = element("button","nk-button nk-button-secondary",label);
  node.type="button";
  node.onclick=action;
  return node;
}
function jacket(title:string) {
  const initial = Array.from(title.trim())[0] ?? "✦";
  const cover = element("span","shelf-jacket");
  cover.setAttribute("aria-hidden","true");
  cover.dataset.tone = String(Array.from(title).reduce((sum,ch)=>sum+(ch.codePointAt(0) ?? 0),0)%3);
  cover.append(element("span","shelf-letter",initial.toLocaleUpperCase("vi")));
  return cover;
}

// Only the fixed keys below can reach CSS. No chapter data or provider callbacks.
const choices=[
  ["size","Cỡ chữ","normal",[["small","Nhỏ"],["normal","Vừa"],["large","Lớn"],["xl","Rất lớn"]]],
  ["leading","Giãn dòng","normal",[["tight","Gọn"],["normal","Vừa"],["loose","Thoáng"]]],
  ["measure","Độ rộng trang","normal",[["narrow","Hẹp"],["normal","Vừa"],["wide","Rộng"]]],
  ["face","Phông chữ","serif",[["serif","Có chân"],["sans","Không chân"]]],
  ["theme","Màu trang","midnight",[["midnight","Đêm"],["paper","Giấy"]]],
] as const;

function preferences() {
  const panel=element("div","reader-options");
  const toggle=button("Tùy chỉnh đọc",()=>{
    fields.hidden=!fields.hidden;
    toggle.setAttribute("aria-expanded",String(!fields.hidden));
  });
  const fields=element("div","reader-fields");
  fields.id="reading-fields";
  fields.hidden=true;
  fields.setAttribute("role","group");
  fields.setAttribute("aria-label","Tùy chỉnh đọc");
  toggle.setAttribute("aria-controls",fields.id);
  toggle.setAttribute("aria-expanded","false");
  const notice=element("span","nk-small nk-muted");
  notice.setAttribute("aria-live","polite");
  const defaults=choices.map(([key,name,initial,options])=>{
    const label=element("label","nk-field nk-small",name);
    const select=element("select","");
    select.autocomplete="off";
    for (const [value,title] of options) select.add(new Option(title,value));
    function apply(raw:string) {
      const option=options.find(([value])=>value===raw);
      const value=option?.[0]??initial;
      panel.dataset[key]=select.value=value;
      return select.selectedOptions[0]?.text;
    }
    select.onchange=()=>{ notice.textContent=name+" · "+apply(select.value); };
    label.append(select);
    fields.append(label);
    return ()=>apply(initial);
  });
  const reset=()=>defaults.forEach(restore=>restore());
  reset();
  fields.append(button("Đặt lại",()=>{
    reset();
    notice.textContent="Đã đặt lại tùy chọn đọc.";
  }));
  panel.append(toggle,notice,fields);
  return panel;
}

/** Mounted only by the isolated harness. No URL, storage or provider access. */
export function mountShelf(root:HTMLElement, load:LoadListing, timeoutMs=12000, read?:ReadChapter,
  progress?:(article:HTMLElement,handle:string)=>HTMLElement,
  tools?:ShelfTools,searchPanel?:typeof mountShelfSearch) {
  let dispose:(()=>void)|undefined;
  const home:Frame = { handle:null, heading:"Thư viện", kind:"novels", page:1, returnIndex:-1 };
  const trail:Frame[]=[];
  let current=home, version=0, closed=false;
  let cancel: (()=>void) | undefined;
  const brand=element("p","shelf-brand nk-small","NovelKioku");
  const heading=element("h1","nk-title");
  heading.tabIndex=-1;
  let reading=-1;
  const options=preferences();
  const back=button("Quay lại",()=>{
    if (reading>=0) return void show(current,reading);
    const parent=trail.pop();
    if (parent) void show(parent,current.returnIndex);
  });
  const refresh=button("Làm mới thư viện",()=>{
    trail.length=0;
    void show(home);
  });
  const nav=element("div","nk-action-row");
  nav.append(back,refresh);
  const status=element("p","nk-muted");
  status.setAttribute("role","status");
  status.setAttribute("aria-atomic","true");
  const body=element("section","shelf-body");
  root.classList.add("nk-shell","private-shelf");
  const header=element("div","shelf-top");
  header.append(heading,nav);
  const notice=element("div","nk-muted");
  notice.setAttribute("aria-live","polite");
  notice.tabIndex=-1;
  // The host just admitted this view. A stale OS hint must not veto initial access.
  let offline=false;
  function connection(event:Event) {
    offline=event.type==="offline";
    notice.textContent=!offline?"Hãy làm mới để kiểm tra bản mới.":"Mất kết nối. Chỉ xem bản đang mở.";
  }
  function block(event:Event) {
    if (!offline || (event instanceof KeyboardEvent && event.key!=="Enter") ||
      !(event.target instanceof Element && event.target.closest("button,form,input[type=search]"))) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    notice.focus();
  }
  const events=["click","submit","keydown"];
  for (const event of events) root.addEventListener(event,block,true);
  window.addEventListener("offline",connection);
  window.addEventListener("online",connection);
  root.replaceChildren(brand,header,notice,status,body);

  function forward(handle:string, heading:string, kind:Shelf, page:number, returnIndex:number) {
    if (closed || offline) return;
    if (trail.length>=64) {
      status.textContent="Đã đạt giới hạn điều hướng. Hãy làm mới thư viện.";
      refresh.focus();
      return;
    }
    trail.push(current);
    void show({ handle,heading,kind,page,returnIndex });
  }

  async function chapter(data:Listing,index:number,standalone=false) {
    const item=data.items[index];
    if (offline || closed || !read || !item?.open || data.kind!=="chapters") return;
    const request=++version;
    cancel?.();
    dispose?.();
    reading=index;
    body.replaceChildren();
    body.setAttribute("aria-busy","true");
    body.setAttribute("aria-label","Nội dung chương");
    back.textContent=standalone?"Quay lại":"Mục lục";
    heading.textContent=item.title;
    heading.focus();
    const context=element("p","nk-small nk-muted",standalone?"Kết quả tìm kiếm":current.heading+" · Chương "+item.position);
    const controls=element("nav","nk-action-row reader-actions");
    controls.setAttribute("aria-label","Điều hướng chương trong tập");
    const prior=button("Chương trước",()=>{
      if (index>0) return void chapter(data,index-1);
      const parent=trail.at(-1);
      if (parent?.kind==="chapters") {
        trail.pop();
        void show(parent,-1,"last");
      }
    });
    const next=button("Chương sau",()=>{
      if (index+1<data.items.length) return void chapter(data,index+1);
      if (!data.next || trail.length>=64) return;
      trail.push(current);
      void show({...current,page:current.page+1,handle:data.next,returnIndex:data.items.length},-1,"first");
    });
    prior.disabled=index===0 && current.page===1;
    const end=index===data.items.length-1 && !data.next;
    next.disabled=end || (index===data.items.length-1 && trail.length>=64);
    const edge=element("span","nk-muted nk-small",end ? "Cuối tập" :
      next.disabled ? "Hãy làm mới thư viện" : prior.disabled ? "Đầu tập" : "");
    controls.append(prior,edge,next);
    controls.hidden=standalone;
    body.append(context,controls,options);
    status.textContent="Đang tải chương…";
    let expired=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      const deadline=new Promise<never>((_,reject)=>{
        cancel=()=>{ clearTimeout(timer); reject(new Error()); };
        timer=setTimeout(()=>{expired=true;reject(new Error());},timeoutMs);
      });
      const result=await Promise.race([read(item.open),deadline]);
      if (closed || request!==version) return;
      if (result.state==="published") {
        const article=element("article","private-reading nk-panel",result.text);
        article.setAttribute("aria-label",item.title);
        article.tabIndex=0;
        if (tools && result.text) dispose=searchPanel?.(body,tools,{article,revision:result.revision,
          reload:()=>void chapter(data,index,standalone)},timeoutMs);
        if (progress) body.append(progress(article,result.revision));
        if (result.text.length) body.append(article);
        status.textContent=result.text.length ? "Đã tải chương." : "Bản dịch đã xuất bản còn trống.";
      } else status.textContent=result.state==="unpublished" ? "Chương chưa xuất bản." : "Không tìm thấy chương.";
    } catch {
      if (closed || request!==version) return;
      status.textContent=expired ? "Đã hết thời gian tải chương." : "Không thể tải chương.";
      const retry=button("Thử lại",()=>void chapter(data,index,standalone));
      body.append(retry);
      retry.focus();
    } finally {
      clearTimeout(timer);
      if (request===version) {
        cancel=undefined;
        body.setAttribute("aria-busy","false");
      }
    }
  }

  function render(data:Listing, frame:Frame, restore:number) {
    if (tools) dispose=searchPanel?.(body,tools,{kind:data.kind,visit(kind,title,handle) {
      if (kind==="chapter") void chapter({kind:"chapters",items:[{title,open:handle,position:null}],next:null},0,true);
      else forward(handle,title,kind==="novel"?"volumes":"chapters",1,-1);
    }},timeoutMs);
    const field=element("div","nk-field");
    const label=element("label","","Lọc tiêu đề trên trang này");
    label.htmlFor="shelf-filter";
    const search=element("input","nk-input");
    search.id=label.htmlFor;
    search.type="search";
    search.autocomplete="off";
    search.spellcheck=false;
    search.maxLength=512;
    field.append(label,search);
    const list=element("ol","shelf-list");
    list.setAttribute("aria-label",labels[frame.kind]);
    const buttons:HTMLButtonElement[]=[];
    const rows=data.items.map((item,index)=>{
      const row=element("li","nk-panel");
      const text=element("span","shelf-text");
      if (item.position!==null) text.append(element("span","nk-small nk-muted",labels[frame.kind]+" "+item.position));
      text.append(element("span","shelf-name",item.title));
      const handle=item.open;
      if (handle) {
        const action=button("",()=>frame.kind==="chapters" ? void chapter(data,index) : forward(handle,item.title,frame.kind==="novels"?"volumes":"chapters",1,index));
        action.classList.add("shelf-select");
        if (frame.kind==="novels") action.append(jacket(item.title));
        const arrow=element("span","shelf-arrow","›");
        arrow.setAttribute("aria-hidden","true");
        action.append(text,arrow);
        buttons.push(action);
        row.append(action);
      } else row.append(text);
      list.append(row);
      return row;
    });
    const next=data.next;
    if (rows.length) body.append(field,list);
    function filter() {
      const query=search.value.trim().toLocaleLowerCase("vi");
      let count=0;
      rows.forEach((row,i)=>{
        row.hidden=!data.items[i]?.title.toLocaleLowerCase("vi").includes(query);
        if (!row.hidden) count++;
      });
      status.textContent=!rows.length ? empty[frame.kind] : !count ? "Không có tiêu đề phù hợp trên trang này."
        : labels[frame.kind]+" · Trang "+frame.page+" · "+count+" trên "+rows.length+" mục";
    }
    search.oninput=filter;
    filter();
    if (next) {
      const more=button("Trang sau",()=>forward(next,frame.heading,frame.kind,frame.page+1,buttons.length-1));
      buttons.push(more);
      body.append(more);
    }
    if (restore>=0) (buttons[restore] ?? heading).focus();
  }

  async function show(frame:Frame,restore=-1,select?:"first"|"last") {
    if (closed || offline) return;
    dispose?.();
    reading=-1;
    back.textContent="Quay lại";
    const request=++version;
    cancel?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    current=frame;
    back.hidden=!trail.length;
    body.replaceChildren();
    body.setAttribute("aria-busy","true");
    body.setAttribute("aria-label",labels[frame.kind]);
    heading.textContent=frame.heading;
    if (request>1) heading.focus();
    status.textContent="Đang tải danh sách…";
    try {
      const deadline=new Promise<never>((_,reject)=>{
        cancel=()=>{ clearTimeout(timer); reject(new Error()); };
        timer=setTimeout(()=>reject(new Error()),timeoutMs);
      });
      const result=await Promise.race([load(frame.handle),deadline]);
      if (closed || request!==version) return;
      if (!result) {
        status.textContent="Không tìm thấy nội dung.";
        return;
      }
      if (result.kind!==frame.kind || result.items.length>50) throw new Error();
      if (select && result.items.length) {
        if (result.kind!=="chapters" || !read) throw new Error();
        void chapter(result,select==="first" ? 0 : result.items.length-1);
        return;
      }
      render(result,frame,restore);
    } catch {
      if (closed || request!==version) return;
      status.textContent="Không thể tải danh sách.";
      const retry=button("Thử lại",()=>void show(frame,restore,select));
      body.replaceChildren(retry);
      retry.focus();
    } finally {
      if (request===version) {
        clearTimeout(timer);
        cancel=undefined;
        body.setAttribute("aria-busy","false");
      }
    }
  }
  void show(home);
  function close() {
    window.removeEventListener("pagehide",close);
    for (const event of events) root.removeEventListener(event,block,true);
    window.removeEventListener("offline",connection);
    window.removeEventListener("online",connection);
    closed=true;
    dispose?.();
    version++;
    cancel?.();
    trail.length=0;
    options.replaceChildren();
    root.replaceChildren();
  }
  window.addEventListener("pagehide",close);
  return close;
}
