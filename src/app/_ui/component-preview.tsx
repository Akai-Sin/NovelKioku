"use client";

import { useRef, useState } from "react";
import { Badge, Button, Panel, TextField } from "./primitives";

export function ComponentPreview() {
  const [value, setValue] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  function openDialog() {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }
  function closeDialog() {
    dialog.current?.close();
  }
  return (
    <Panel id="component-preview" title="Mẫu thành phần giao diện">
      <p className="nk-muted nk-small mt-2">Chỉ minh họa tương tác tại chỗ; không gửi hoặc lưu dữ liệu.</p>
      <div className="nk-component-stack">
        <div className="nk-action-row" aria-label="Trạng thái mẫu" role="group">
          <Badge>Đã khóa</Badge>
          <Badge tone="success">Đã lưu (mẫu)</Badge>
          <Badge tone="warning">Xung đột</Badge>
          <Badge tone="danger">Lỗi</Badge>
        </div>
        <TextField id="preview-title" label="Tiêu đề mẫu" description="Tối đa 120 ký tự, chỉ tồn tại trong trang hiện tại."
          value={value} onChange={setValue} />
        <div className="nk-action-row">
          <Button onClick={openDialog}>Mở hộp thoại mẫu</Button>
          <Button variant="secondary" onClick={() => { setValue(""); document.getElementById("preview-title")?.focus(); }} disabled={!value}>Xóa nội dung mẫu</Button>
          <Button disabled>Chưa khả dụng</Button>
        </div>
      </div>
      <dialog ref={dialog} className="nk-dialog" onKeyDown={event => {
        if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
        const actions = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled");
        const first = actions[0];
        const last = actions[actions.length - 1];
        if (first && last && event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }} aria-labelledby="preview-dialog-title" aria-describedby="preview-dialog-description">
        <h3 id="preview-dialog-title" className="nk-heading">Hộp thoại mẫu</h3>
        <p id="preview-dialog-description" className="nk-muted mt-2">Thao tác này không thay đổi thư viện hoặc dữ liệu trên máy chủ.</p>
        <div className="nk-action-row mt-4">
          <Button onClick={closeDialog}>Đóng hộp thoại</Button>
          <Button variant="secondary" onClick={closeDialog}>Quay lại</Button>
        </div>
      </dialog>
    </Panel>
  );
}
