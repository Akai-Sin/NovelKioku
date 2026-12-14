"use client";

import { useState } from "react";
import { Badge, Button, TextField } from "./primitives";

const stories = [
  { id: "rain", title: "Sau cơn mưa", chapters: [
    { title: "Chương 1 — Hiên nhà", text: "Mưa đã tạnh. Ánh sáng dịu dàng phủ lên những bậc thềm. Tôi mở cửa sổ, lắng nghe tiếng lá khẽ lay động trong gió." },
    { title: "Chương 2 — Một tách trà", text: "Hương trà ấm lan trong căn phòng nhỏ. Trên bàn, cuốn sách vẫn nằm ở trang hôm qua. Tôi ngồi xuống và đọc thêm vài dòng." },
  ] },
  { id: "light", title: "Ánh đèn bên cửa sổ", chapters: [
    { title: "Chương 1 — Buổi tối", text: "Con đường trở nên yên tĩnh khi trời tối. Một ngọn đèn bên cửa sổ vẫn sáng, như lời nhắc rằng luôn có một nơi để trở về." },
  ] },
] as const;
type Mode = "ready" | "empty" | "loading" | "error";
function StatePicker({ id, value, onChange }: { id: string; value: Mode; onChange: (value: Mode) => void }) {
  return (
    <div className="nk-field">
      <label htmlFor={id}>Trạng thái mô phỏng<span className="sr-only">{id === "library-demo-state" ? " thư viện" : " đọc truyện"}</span></label>
      <select id={id} className="nk-input" value={value} onChange={event => {
        const next = event.currentTarget.value;
        if (next === "ready" || next === "empty" || next === "loading" || next === "error") onChange(next);
      }}>
        <option value="ready">Sẵn sàng</option>
        <option value="empty">Trống</option>
        <option value="loading">Đang tải</option>
        <option value="error">Lỗi</option>
      </select>
    </div>
  );
}
function StateMessage({ mode, id, retry }: { mode: Mode; id: string; retry: () => void }) {
  return (
    <div data-state={mode} className={mode === "ready" ? "sr-only" : "nk-preview-state"}>
      <p role="status">{mode === "ready" ? "Sẵn sàng." : mode === "empty" ? "Không có nội dung mẫu." : mode === "loading" ? "Đang tải (mô phỏng)." : "Không tải được nội dung (mô phỏng)."}</p>
      {mode !== "ready" && <Button variant="secondary" onClick={() => {
        retry();
        document.getElementById(id)?.focus();
      }}>Trở về dữ liệu mẫu</Button>}
    </div>
  );
}
export function LibraryPreview({ index }: { index: number }) {
  const [mode, setMode] = useState<Mode>("ready");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("rain");
  const matches = stories.filter(story => story.title.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  const story = stories.find(item => item.id === selected);
  return (
    <div className="nk-feature-preview">
      <Badge>2 truyện tự tạo · Không phải thư viện thật</Badge>
      <StatePicker id="library-demo-state" value={mode} onChange={setMode} />
      <StateMessage id="library-demo-state" mode={mode} retry={() => setMode("ready")} />
      {mode === "ready" && <>
        <div className="nk-night">
          <p className="nk-small">TRUYỆN MẪU</p>
          <h4>Sau cơn mưa</h4>
          <p>{stories[0].chapters[index]?.title}</p>
          <a className="nk-button nk-button-primary" href="#reader-preview">{index ? "Đọc tiếp" : "Đọc thử"} <span aria-hidden="true">→</span></a>
        </div>
        <TextField id="library-demo-search" label="Tìm truyện mẫu" description="Lọc hai tiêu đề mẫu trong trang." value={query} onChange={setQuery} />
        <p role="status" className="nk-muted nk-small">{matches.length} truyện mẫu</p>
        {matches.length === 0 ? <p>Không tìm thấy truyện phù hợp.</p> :
          <ul className="nk-catalog-list" aria-label="Danh sách truyện mẫu">
            {matches.map(item => <li key={item.id} data-selected={item.id === selected}>
              <span className="nk-book-art" aria-hidden="true" data-story={item.id} />
              <h4>{item.title}</h4><p className="nk-muted nk-small">{item.chapters.length} chương mẫu</p>
              <Button variant="secondary" onClick={() => setSelected(item.id)}>Xem chương: {item.title}</Button>
            </li>)}
          </ul>}
        {story && matches.some(item => item.id === story.id) && <div className="nk-contents" role="group" aria-label="Danh sách chương mẫu" aria-live="polite" aria-atomic="true">
          <h4 className="nk-heading">{story.title}</h4>
          <ol className="nk-chapter-list">{story.chapters.map(chapter => <li key={chapter.title}>{chapter.title}</li>)}</ol>
        </div>}
      </>}
    </div>
  );
}
export function ReaderPreview({ index, setIndex }: { index: number; setIndex: (index: number) => void }) {
  const [mode, setMode] = useState<Mode>("ready");
  const [large, setLarge] = useState(false);
  const [relaxed, setRelaxed] = useState(false);
  const chapters = stories[0].chapters;
  const chapter = chapters[index] ?? chapters[0];
  function changeChapter(next: number) {
    setIndex(next);
    requestAnimationFrame(() => document.getElementById("reader-demo-chapter")?.focus());
  }
  return (
    <div className="nk-feature-preview">
      <Badge>Đoạn văn tự tạo · Không lưu tiến độ</Badge>
      <StatePicker id="reader-demo-state" value={mode} onChange={setMode} />
      <StateMessage id="reader-demo-state" mode={mode} retry={() => setMode("ready")} />
      {mode === "ready" && <>
        <div className="nk-action-row">
          <Button variant="secondary" onClick={() => setLarge(value => !value)}>{large ? "Cỡ chữ mặc định" : "Tăng cỡ chữ"}</Button>
          <Button variant="secondary" onClick={() => setRelaxed(value => !value)}>{relaxed ? "Giãn dòng mặc định" : "Tăng giãn dòng"}</Button>
        </div>
        <article aria-labelledby="reader-demo-chapter" className="nk-reader-paper">
          <p className="nk-muted nk-small">Sau cơn mưa · Nội dung mẫu</p>
          <h4 tabIndex={-1} id="reader-demo-chapter" className="nk-heading">{chapter.title}</h4>
          <div className={`nk-reader-body${large ? " nk-reader-large" : ""}${relaxed ? " nk-reader-relaxed" : ""}`} lang="vi">
            <p>{chapter.text}</p>
            <p>{index === 0 ? "Từ mái hiên, những giọt nước cuối cùng rơi xuống mặt sân. Đằng xa, mây vừa tách ra, để lộ một khoảng trời xanh thẫm và vầng trăng trắng mỏng." : "Một chiếc lá khô rơi ra từ giữa hai trang sách. Tôi chợt nhớ buổi chiều mình đặt nó vào đó, khi mùa mưa còn chưa kịp đến."}</p>
          </div>
          <p className="nk-muted nk-small">Chương {index + 1}/{chapters.length}</p>
          <div className="nk-action-row">
            <Button variant="secondary" disabled={index === 0} onClick={() => changeChapter(index - 1)}>Chương trước</Button>
            <Button disabled={index === chapters.length - 1} onClick={() => changeChapter(index + 1)}>Chương sau</Button>
          </div>
        </article>
      </>}
    </div>
  );
}
