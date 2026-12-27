"use client";
import { useLayoutEffect, useRef, useState } from "react";
import type { Story } from "@/lib/story";

type Chapters = Story["chapters"];
type Row = { original: number; chapter: Chapters[number] };

export function ChapterOrder({
  chapters,
  offset,
  selected,
  apply,
}: {
  chapters: Chapters;
  offset: number;
  selected: number;
  apply: (chapters: Chapters, index: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const follow = useRef<number | null>(null);
  const [announcement, announce] = useState("");
  // The original index identifies the chapter for this dialog even with duplicate titles.
  useLayoutEffect(() => {
    if (!rows.length) return;
    const panel = dialog.current;
    if (!panel) return;
    if (!panel.open) panel.showModal();
    if (follow.current !== null)
      panel
        .querySelector(`[data-original="${follow.current}"]`)
        ?.scrollIntoView({ block: "nearest" });
    follow.current = null;
  }, [rows]);

  function move(from: number, to: number) {
    const row = rows[from];
    if (
      !row ||
      !Number.isInteger(to) ||
      to === from ||
      to < 0 ||
      to >= rows.length
    )
      return;
    const next = rows.slice();
    next.splice(from, 1);
    next.splice(to, 0, row);
    follow.current = row.original;
    setRows(next);
    announce(
      `Đã chuyển chương ${row.original + offset + 1} đến vị trí ${to + offset + 1}.`,
    );
  }

  return (
    <>
      <button
        type="button"
        className="control order-open"
        disabled={chapters.length < 2}
        aria-haspopup="dialog"
        onClick={() => {
          follow.current = selected;
          announce("");
          setRows(chapters.map((chapter, original) => ({ chapter, original })));
        }}
      >
        Sắp xếp
      </button>
      <dialog
        className="chapter-order"
        ref={dialog}
        aria-labelledby="order-heading"
        aria-describedby="order-help"
        onClose={() => setRows([])}
      >
        <h2 id="order-heading">Sắp xếp chương</h2>
        <p id="order-help">
          Chọn số thứ tự mới hoặc dùng mũi tên. Sau khi áp dụng, hãy lưu truyện
          để cập nhật thứ tự.
        </p>
        <ol>
          {rows.map(({ chapter, original }, index) => {
            const title = chapter.title.trim() || "Chưa đặt tên";
            const label = `Chương ${original + offset + 1} · ${title}`;
            return (
              <li
                key={original}
                data-original={original}
                aria-current={original === selected ? "true" : undefined}
              >
                {rows.length > 50 ? (
                  <input
                    className="order-number"
                    type="number"
                    inputMode="numeric"
                    aria-label={"Vị trí của " + label}
                    min={offset + 1}
                    max={rows.length + offset}
                    key={index}
                    defaultValue={index + offset + 1}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        event.currentTarget.blur();
                      }
                    }}
                    onBlur={(event) => {
                      const target = event.currentTarget.valueAsNumber;
                      if (
                        event.currentTarget.checkValidity() &&
                        Number.isInteger(target)
                      )
                        move(index, target - offset - 1);
                      else
                        event.currentTarget.value = String(index + offset + 1);
                    }}
                  />
                ) : (
                  <select
                    aria-label={"Vị trí của " + label}
                    value={index}
                    onChange={(e) => move(index, Number(e.target.value))}
                  >
                    {rows.map((_, i) => (
                      <option key={i} value={i}>
                        {i + offset + 1}
                      </option>
                    ))}
                  </select>
                )}
                <div>
                  <strong>{title}</strong>
                  <small>
                    {original === selected ? "Đang sửa · " : ""}Chương{" "}
                    {original + offset + 1}
                  </small>
                </div>
                <button
                  type="button"
                  aria-label={"Đưa lên · " + label}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={"Đưa xuống · " + label}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  ↓
                </button>
              </li>
            );
          })}
        </ol>
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
        <div className="order-actions">
          <button
            type="button"
            className="control"
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          <button
            type="button"
            className="control"
            disabled={!rows.some((row, i) => row.original !== i)}
            onClick={() => {
              const index = rows.findIndex((row) => row.original === selected);
              if (index < 0 || rows.length !== chapters.length) return;
              dialog.current?.close();
              apply(
                rows.map((row) => row.chapter),
                index,
              );
            }}
          >
            Áp dụng
          </button>
        </div>
      </dialog>
    </>
  );
}
