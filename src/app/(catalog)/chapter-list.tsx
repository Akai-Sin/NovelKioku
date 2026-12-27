"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { searchKey } from "./books";
import { Destination } from "./destination";

export function ChapterList({
  titles,
  sections = [],
  position,
  root,
  suffix,
  dismiss,
}: {
  titles: string[];
  sections?: import("@/lib/volumes").Group[];
  position: number;
  root: string;
  suffix: string;
  dismiss: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [query, setQuery] = useState("");
  const term = searchKey(query);
  const labels = new Map(sections.map((g) => [g.start + 1, g.title]));
  const matches = titles
    .map((title, index) => ({ title, number: index + 1 }))
    .filter(
      ({ number, title }) =>
        !term ||
        (/^\d+$/.test(term)
          ? number === Number(term)
          : searchKey(title).includes(term)),
    );

  useLayoutEffect(() => {
    const dialog = modal.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useLayoutEffect(() => {
    const container = list.current;
    if (!container) return;
    const current = container.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    container.scrollTop =
      current && !term
        ? current.offsetTop -
          (container.clientHeight - current.offsetHeight) / 2
        : 0;
  }, [term]);

  function close() {
    modal.current?.close();
  }
  return (
    <dialog
      className="chapter-list"
      ref={modal}
      aria-labelledby="chapter-list-title"
      onClose={dismiss}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } =
          event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < left ||
          event.clientX > right ||
          event.clientY < top ||
          event.clientY > bottom
        )
          close();
      }}
    >
      <div className="chapter-list-bar">
        <h2 id="chapter-list-title">Danh sách chương</h2>
        <button
          type="button"
          aria-label="Đóng danh sách chương"
          onClick={close}
        >
          ×
        </button>
      </div>
      {titles.length > 8 && (
        <input
          type="search"
          aria-label="Tìm theo số hoặc tên chương"
          placeholder="Tìm theo số hoặc tên chương"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      )}
      <ol ref={list}>
        {matches.map(({ title, number }) => {
          const label = (
            <>
              <small>Chương {number}</small>
              <strong>{title}</strong>
            </>
          );
          return (
            <li key={number}>
              {!term && labels.has(number) && <h3>{labels.get(number)}</h3>}
              {number === position ? (
                <button type="button" aria-current="page" onClick={close}>
                  {label}
                  <span>Đang đọc</span>
                </button>
              ) : (
                <Destination href={root + number + suffix}>{label}</Destination>
              )}
            </li>
          );
        })}
      </ol>
      {matches.length === 0 && <div role="status">Không tìm thấy chương.</div>}
    </dialog>
  );
}

export function VolumeSection({
  group,
  children,
}: {
  group: import("@/lib/volumes").Group;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section>
      <h3>
        <button
          className="volume-toggle"
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span>{group.title}</span>
          <small>{group.count} chương</small>
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
      </h3>
      <div hidden={!open}>{children}</div>
    </section>
  );
}
