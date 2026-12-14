"use client";

import { useEffect, useState } from "react";
import { Badge, Button } from "./primitives";

const defaultRevisions = [
  { id: "r2", title: "Phiên bản mẫu 2", text: "Mưa đã tạnh. Ánh sáng dịu dàng phủ lên những bậc thềm." },
  { id: "r1", title: "Phiên bản mẫu 1", text: "Cơn mưa dừng lại. Ánh sáng phủ lên bậc thềm." },
] as const;
const modes = [
  { id: "ready", label: "Sẵn sàng", message: "Có thể chỉnh sửa bản nháp mẫu." },
  { id: "locked", label: "Đã khóa", message: "Mô phỏng khóa truy cập. Không phải cơ chế xác thực." },
  { id: "unlocking", label: "Đang mở khóa", message: "Đang mở khóa (mô phỏng), chưa cho phép lưu." },
  { id: "unavailable", label: "Không khả dụng", message: "Dịch vụ không khả dụng (mô phỏng). Bản nháp mẫu không bị thay thế." },
  { id: "conflict", label: "Xung đột", message: "Có phiên bản mới hơn (mô phỏng). Giữ nguyên bản nháp; kiểm tra lịch sử trước khi tiếp tục." },
  { id: "stale", label: "Phiên hết hạn", message: "Phiên hết hạn (mô phỏng). Không lưu; không yêu cầu đăng nhập thật." },
  { id: "failed", label: "Lỗi lưu", message: "Lưu thất bại (mô phỏng). Bản nháp mẫu vẫn còn trong trang." },
  { id: "recovery", label: "Cần khôi phục", message: "Cần khôi phục (mô phỏng). Kiểm tra nội dung trước khi tạo bản nháp mới." },
] as const;
type Scenario = typeof modes[number]["id"];
type Mode = Scenario | "saving" | "saved";
const limit = 12000;

export function StudioPreview({ sample }: { sample?: { first: string; second: string } }) {
  const revisions = sample ? [
    { ...defaultRevisions[0], text: sample.first + "\n\n" + sample.second },
    { ...defaultRevisions[1], text: sample.first },
  ] as const : defaultRevisions;
  const [draft, setDraft] = useState<string>(revisions[0].text);
  const [saved, setSaved] = useState<string>(revisions[0].text);
  const [mode, setMode] = useState<Mode>("ready");
  const [revisionId, setRevisionId] = useState<string>("r2");
  const revision = revisions.find(item => item.id === revisionId) ?? revisions[0];
  const editable = mode === "ready" || mode === "saved";
  const dirty = draft !== saved;
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const blank = !draft.trim();
  function editDraft() {
    setMode("ready");
    requestAnimationFrame(() => document.getElementById("studio-demo-draft")?.focus());
  }
  const message = mode === "saving" ? "Đang lưu (mô phỏng). Chưa ghi dữ liệu." :
    mode === "saved" ? "Đã lưu mẫu trong bộ nhớ của trang. Không ghi lên máy chủ." :
    modes.find(item => item.id === mode)?.message ?? modes[0].message;
  return (
    <div className="nk-feature-preview nk-studio">
      <Badge>Chỉ dùng nội dung tự tạo · Không nhập bản dịch thật</Badge>
      <p className="nk-muted nk-small">Thay đổi chỉ tồn tại trên trang này và sẽ mất khi tải lại.</p>
      {!sample && <div className="nk-field">
        <label htmlFor="studio-demo-state">Tình huống mô phỏng</label>
        <select id="studio-demo-state" className="nk-input" value={mode === "saving" || mode === "saved" ? "ready" : mode} onChange={event => {
          const next = modes.find(item => item.id === event.currentTarget.value);
          if (next) setMode(next.id);
        }}>
          {modes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>}
      <div className="nk-studio-status" data-state={mode}>
        <p role="status">{blank && editable ? "Bản nháp trống. Nhập nội dung trước khi lưu." : message}</p>
        <p className="nk-muted nk-small">{dirty ? "Bản nháp mẫu có thay đổi." : "Bản nháp mẫu chưa có thay đổi."}</p>
      </div>
      <div className="nk-studio-grid">
        <div className="nk-field">
          <label htmlFor="studio-demo-draft">Bản dịch tiếng Việt (mẫu)</label>
          <textarea id="studio-demo-draft" className="nk-input nk-studio-editor" lang="vi" rows={8} maxLength={limit}
            autoComplete="off" spellCheck={false} aria-invalid={blank} aria-describedby="studio-demo-help" readOnly={!editable} value={draft}
            onChange={event => { setDraft(event.currentTarget.value); setMode("ready"); }} />
          <p className="nk-muted nk-small">{draft.length}/{limit} đơn vị UTF-16 · <span id="studio-demo-help">Chỉ chỉnh sửa dữ liệu mẫu. Cần có nội dung để lưu.</span></p>
          <div className="nk-action-row">
            <Button disabled={!editable || !dirty || blank} onClick={() => {
              setMode("saving");
              requestAnimationFrame(() => document.getElementById("studio-complete")?.focus());
            }}>Lưu mô phỏng</Button>
            {mode === "saving" && <Button id="studio-complete" variant="secondary" onClick={() => {
              setSaved(draft); setMode("saved");
              requestAnimationFrame(() => document.getElementById("studio-demo-draft")?.focus());
            }}>Hoàn tất lưu mẫu</Button>}
            {!editable && <Button variant="secondary" onClick={editDraft}>Tiếp tục bản nháp mẫu</Button>}
          </div>
        </div>
        <div className="nk-studio-history">
          <h4 className="nk-heading">Lịch sử phiên bản mẫu</h4>
          <div className="nk-field">
            <label htmlFor="studio-demo-revision">Chọn phiên bản để xem</label>
            <select id="studio-demo-revision" className="nk-input" value={revisionId} onChange={event => setRevisionId(event.currentTarget.value)}>
              {revisions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <p className="nk-studio-text" data-testid="studio-revision-text">{revision.text}</p>
          <p className="nk-muted nk-small">Đưa phiên bản vào bản nháp sẽ thay nội dung mẫu hiện tại, không thay đổi lịch sử.</p>
          <Button variant="secondary" disabled={!editable || draft === revision.text} onClick={() => { setDraft(revision.text); editDraft(); }}>Thay bản nháp bằng phiên bản mẫu</Button>
        </div>
      </div>
      <section aria-labelledby="studio-demo-preview">
        <h4 id="studio-demo-preview" className="nk-heading">Xem trước bản nháp</h4>
        <p className="nk-reader-body nk-studio-text" data-testid="studio-draft-preview">{draft || "Bản nháp mẫu trống."}</p>
      </section>
    </div>
  );
}
