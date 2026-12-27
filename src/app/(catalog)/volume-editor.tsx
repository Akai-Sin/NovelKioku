import { useRef, useState } from "react";
import type { Volume, Chapter } from "@/lib/volumes";

export function VolumeEditor({
  volumes,
  chapters,
  apply,
}: {
  volumes: Volume[];
  chapters: Chapter[];
  apply: (next: Volume[]) => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Volume[]>([]);
  const [name, setName] = useState("");
  const assigned = new Map<string, number>();
  for (const chapter of chapters)
    if (chapter.volume)
      assigned.set(chapter.volume, (assigned.get(chapter.volume) ?? 0) + 1);
  function move(index: number, offset: number) {
    const next = rows.slice();
    const [row] = next.splice(index, 1);
    if (!row) return;
    next.splice(index + offset, 0, row);
    setRows(next);
  }
  function create() {
    if (!name.trim()) return;
    setRows([...rows, { id: crypto.randomUUID(), title: name.trim() }]);
    setName("");
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="control"
        onClick={() => {
          setRows(volumes);
          setName("");
          panel.current?.showModal();
        }}
      >
        Phân tập truyện
      </button>
      <dialog
        ref={panel}
        className="set-dialog volume-editor"
        aria-labelledby="volume-heading"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            if (e.target.name === "new-volume") create();
          }
        }}
      >
        <h2 id="volume-heading">Phân tập truyện</h2>
        <p className="hint">
          Đổi tên hoặc sắp xếp tập. Khi xóa tập, các chương sẽ chuyển về “Chưa
          phân tập”.
        </p>
        {rows.map((v, i) => (
          <div className="volume-edit" key={v.id}>
            <input
              aria-label={"Tên tập " + (i + 1)}
              value={v.title}
              maxLength={120}
              onChange={(e) =>
                setRows(
                  rows.map((row) =>
                    row.id === v.id ? { ...v, title: e.target.value } : row,
                  ),
                )
              }
            />
            <div className="tools">
              <small>{assigned.get(v.id) ?? 0} chương</small>
              <button
                type="button"
                className="control"
                aria-label={"Đưa tập lên · " + v.title}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="control"
                aria-label={"Đưa tập xuống · " + v.title}
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className="remove-item"
                aria-label={"Xóa tập · " + v.title}
                onClick={() => setRows(rows.filter((row) => row.id !== v.id))}
              >
                Xóa tập
              </button>
            </div>
          </div>
        ))}
        <div className="volume-edit">
          <input
            name="new-volume"
            maxLength={120}
            aria-label="Tên tập mới"
            placeholder="Tên tập mới"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="button"
            className="control"
            disabled={!name.trim()}
            onClick={create}
          >
            + Thêm tập
          </button>
        </div>
        <div className="tools">
          <button
            type="button"
            className="control"
            onClick={() => panel.current?.close()}
          >
            Hủy
          </button>
          <button
            type="button"
            className="btn"
            disabled={rows.some((v) => !v.title.trim())}
            onClick={() => {
              const next = rows.map((v) => ({ ...v, title: v.title.trim() }));
              if (name.trim())
                next.push({ id: crypto.randomUUID(), title: name.trim() });
              apply(next);
              panel.current?.close();
            }}
          >
            Áp dụng
          </button>
        </div>
      </dialog>
    </>
  );
}
