import type { Listing, LoadListing, Shelf } from "../../modules/library/view.ts";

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

/** Mounted only by the isolated harness. No URL, storage or provider access. */
export function mountShelf(root:HTMLElement, load:LoadListing, timeoutMs=12000) {
  const home:Frame = { handle:null, heading:"Thư viện", kind:"novels", page:1, returnIndex:-1 };
  const trail:Frame[]=[];
  let current=home, version=0, closed=false;
  let cancel: (()=>void) | undefined;
  const brand=element("p","shelf-brand nk-small","NovelKioku");
  const heading=element("h1","nk-title");
  heading.tabIndex=-1;
  const back=button("Quay lại",()=>{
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
  root.replaceChildren(brand,header,status,body);

  function forward(handle:string, heading:string, kind:Shelf, page:number, returnIndex:number) {
    if (closed) return;
    if (trail.length>=64) {
      status.textContent="Đã đạt giới hạn điều hướng. Hãy làm mới thư viện.";
      refresh.focus();
      return;
    }
    trail.push(current);
    void show({ handle,heading,kind,page,returnIndex });
  }

  function render(data:Listing, frame:Frame, restore:number) {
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
        const action=button("",()=>forward(handle,item.title,frame.kind==="novels"?"volumes":"chapters",1,index));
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

  async function show(frame:Frame,restore=-1) {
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
      render(result,frame,restore);
    } catch {
      if (closed || request!==version) return;
      status.textContent="Không thể tải danh sách.";
      const retry=button("Thử lại",()=>void show(frame,restore));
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
  return () => {
    closed=true;
    version++;
    cancel?.();
    trail.length=0;
    root.replaceChildren();
  };
}
