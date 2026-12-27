import { useRef, useState } from "react";
import type { ReaderCloud } from "./reader-cloud";
import { positionPrefix } from "./reading-position";

function removeLocal(scope: string, books: number[], all: boolean) {
  const prefix = positionPrefix + scope + "/novel/";
  const keys = all
    ? Object.keys(localStorage).filter(
        (key) =>
          key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)),
      )
    : books.map((book) => prefix + book);
  for (const key of keys) localStorage.removeItem(key);
}

export function HistoryControls({
  ids,
  selected,
  select,
  scope,
  cloud,
}: {
  ids: number[];
  selected: number[] | null;
  select: (next: number[] | null) => void;
  scope: string;
  cloud: ReaderCloud | undefined;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [request, setRequest] = useState<{
    books: number[];
    all: boolean;
    cloud: ReaderCloud | undefined;
    scope: string;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const selection = new Set(selected);
  const chosen = ids.filter((id) => selection.has(id));
  const every = chosen.length === ids.length;
  function confirm(all: boolean) {
    setError(false);
    setRequest({ books: all ? ids : chosen, all, scope, cloud });
    dialog.current?.showModal();
  }
  async function remove() {
    if (!request || busy) return;
    setBusy(true);
    setError(false);
    try {
      if (request.cloud !== cloud || request.scope !== scope)
        throw new Error("SESSION_CHANGED");
      if (cloud) await cloud.forget(request.books, request.all);
      if (!cloud || (cloud.reader && scope))
        removeLocal(scope, request.books, request.all);
      select(null);
      dialog.current?.close();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="line history-heading">
        <h1>Lịch sử đọc</h1>
        {ids.length > 0 && (
          <button
            type="button"
            className="control"
            aria-expanded={!!selected}
            onClick={() => select(selected ? null : [])}
          >
            {selected ? "Xong" : "Quản lý"}
          </button>
        )}
      </div>
      {selected && ids.length > 0 && (
        <div className="history-actions">
          <button
            type="button"
            className="control"
            onClick={() => select(every ? [] : ids)}
          >
            {every ? "Bỏ chọn tất cả" : "Chọn tất cả"}
          </button>
          <button
            type="button"
            className="remove-item"
            disabled={!chosen.length}
            onClick={() => confirm(false)}
          >
            Xóa đã chọn ({chosen.length})
          </button>
          <button
            type="button"
            className="remove-item"
            onClick={() => confirm(true)}
          >
            Xóa tất cả
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className="set-dialog"
        aria-labelledby="history-question"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2 id="history-question">
          {request?.all
            ? "Xóa toàn bộ lịch sử đọc?"
            : "Xóa lịch sử của " + (request?.books.length ?? 0) + " truyện?"}
        </h2>
        <p>
          Vị trí đọc và mục Đang đọc tương ứng sẽ bị xóa{" "}
          {cloud
            ? "trên mọi thiết bị của tài khoản này"
            : "trên trình duyệt này"}
          . Yêu thích, Bộ sưu tập và cỡ chữ vẫn được giữ lại.
        </p>
        {error && (
          <p role="alert">
            Chưa xác nhận được kết quả. Hãy kiểm tra kết nối và thử lại.
          </p>
        )}
        <div className="history-actions">
          <button
            type="button"
            className="control"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          <button
            type="button"
            className="remove-item"
            disabled={busy}
            onClick={() => void remove()}
          >
            Xác nhận xóa
          </button>
        </div>
      </dialog>
    </>
  );
}
