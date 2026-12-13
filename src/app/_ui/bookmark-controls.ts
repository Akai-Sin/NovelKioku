import type { BookmarkAction, BookmarkView, Command } from "../../modules/reader/bookmarks.ts";

export function bookmarkControls(handle:string,act:BookmarkAction,position:()=>number|null,resume:(index:number)=>void) {
  const panel=document.createElement("section");
  panel.setAttribute("aria-label","Dấu trang trong chương");
  panel.className="save-location nk-action-row";
  const status=document.createElement("p");
  status.setAttribute("role","status");
  status.className="nk-muted nk-small";
  const rows=document.createElement("div");
  rows.className="bookmark-items";
  const button=(label:string,action:()=>void)=>{
    const b=document.createElement("button");
    b.type="button";
    b.className="nk-button nk-button-secondary";
    b.textContent=label;
    b.onclick=action;
    return b;
  };
  const list=button("Dấu trang",()=>void send({op:"list"}));
  const create=button("Đánh dấu vị trí",()=>{
    const mark=position();
    if(mark===null) status.textContent="Hãy chọn đúng ranh giới ký tự.";
    else void send({op:"create",mark});
  });
  const messages:Record<Exclude<BookmarkView["state"],"list">,string>={
    created:"Đã thêm dấu trang.",duplicate:"Vị trí này đã được đánh dấu.",removed:"Đã xóa dấu trang.",
    older:"Dấu thuộc phiên bản cũ.",outdated:"Chương đã đổi. Hãy mở lại chương.",
    invalid:"Dấu trang không hợp lệ.",missing:"Dấu không còn tồn tại.",limit:"Đã đạt giới hạn dấu trang.",
    unavailable:"Chưa xác nhận được. Hãy xem lại danh sách dấu trang.",current:"Đã đến dấu trang."
  };
  async function send(command:Command) {
    if(!panel.isConnected || list.disabled) return;
    list.disabled=create.disabled=true;
    rows.replaceChildren();
    status.textContent="Đang kiểm tra dấu trang…";
    let result:BookmarkView;
    try { result=await act(handle,command); }
    catch { result={state:"unavailable"}; }
    if(!panel.isConnected) return;
    list.disabled=false;
    create.disabled=result.state==="unavailable" || result.state==="outdated";
    if(result.state==="list") {
      status.textContent=result.items.length?"Số dấu trong chương là "+result.items.length+".":"Chương chưa có dấu trang.";
      result.items.forEach(({handle:entry,offset},i)=>{
        const row=document.createElement("div");
        row.className="nk-action-row";
        const n=i+1;
        const label=document.createElement("span");
        label.textContent="Dấu "+n+" · "+(offset===null?"Phiên bản cũ":"Byte "+offset);
        row.append(label);
        if(offset!==null) row.append(button("Đọc từ dấu "+n,()=>void send({op:"resume",entry})));
        row.append(button("Xóa dấu "+n,()=>void send({op:"remove",entry})));
        rows.append(row);
      });
    } else status.textContent=messages[result.state];
    list.focus({preventScroll:true});
    if(result.state==="current") resume(result.index);
  }
  panel.append(list,create,status,rows);
  return panel;
}
