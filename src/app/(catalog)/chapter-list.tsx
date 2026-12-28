"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { useChapterSearch } from "./chapter-search";
import { ChapterNumber } from "./resume";
import type { Group } from "@/lib/volumes";
import { Destination } from "./destination";

export function ChapterList({
  titles,
  sections = [],
  position,
  root,
  suffix,
  pick,
  dismiss,
}: {
  titles: string[];
  sections?: Group[];
  position?: number;
  dismiss: () => void;
} & (
  | { root: string; suffix: string; pick?: never }
  | { pick: (number: number) => void; root?: never; suffix?: never }
)) {
  const modal = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const { controls, matches, labels, term, volume } = useChapterSearch(
    titles,
    sections,
  );
  useLayoutEffect(() => {
    const dialog = modal.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useLayoutEffect(() => {
    const container = list.current;
    if (!container) return;
    const current = container.querySelector<HTMLElement>("[aria-current]");
    container.scrollTop =
      current && !term
        ? current.offsetTop -
          (container.clientHeight - current.offsetHeight) / 2
        : 0;
  }, [term, volume]);

  function close() {
    modal.current?.close();
  }
  return (
    <dialog
      className="chapter-list"
      data-compact={titles.length <= 3 && sections.length === 0}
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
        <h2 id="chapter-list-title">
          {position === undefined ? "Mục lục" : "Danh sách chương"}
        </h2>
        <button
          type="button"
          aria-label="Đóng danh sách chương"
          onClick={close}
        >
          ×
        </button>
      </div>
      {controls}
      <ol ref={list}>
        {matches.map(({ title, number }) => {
          const label = (
            <>
              {position === undefined ? (
                <ChapterNumber number={number} />
              ) : (
                <small>Chương {number}</small>
              )}
              <strong>{title}</strong>
            </>
          );
          return (
            <li key={number}>
              {labels.has(number) && <h3>{labels.get(number)}</h3>}
              {number === position ? (
                <button type="button" aria-current="page" onClick={close}>
                  {label}
                  <span>Đang đọc</span>
                </button>
              ) : pick ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    pick(number);
                  }}
                >
                  {label}
                </button>
              ) : (
                <Destination href={root + number + suffix}>{label}</Destination>
              )}
            </li>
          );
        })}
      </ol>
    </dialog>
  );
}

type Contents = {
  titles: string[];
  root: string;
  sections?: Group[];
};

export function ContentsButton({ titles, root, sections = [] }: Contents) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="control"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Mục lục
      </button>
      {open && (
        <ChapterList
          titles={titles}
          sections={sections}
          root={root + "/chapter/"}
          suffix=""
          dismiss={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function ChapterIndex({ titles, root, sections = [] }: Contents) {
  function rows(start: number, count: number) {
    return titles.slice(start, start + count).map((title, offset) => {
      const number = start + offset + 1;
      return (
        <Destination
          className="row"
          key={number}
          href={root + "/chapter/" + number}
        >
          <ChapterNumber number={number} />
          <b>{title}</b>
          <span aria-hidden="true">→</span>
        </Destination>
      );
    });
  }
  return (
    <>
      <div className="line">
        <h2>Danh sách chương</h2>
      </div>
      {sections.length
        ? sections.map((group) => (
            <VolumeSection key={group.id ?? "loose"} group={group}>
              {rows(group.start, group.count)}
            </VolumeSection>
          ))
        : rows(0, titles.length)}
    </>
  );
}

function VolumeSection({
  group,
  children,
}: {
  group: Group;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <section>
      <h3>
        <button
          className="volume-toggle"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{group.title}</span>
          <small>{group.count} chương</small>
          <span aria-hidden="true">{expanded ? "−" : "+"}</span>
        </button>
      </h3>
      <div hidden={!expanded}>{children}</div>
    </section>
  );
}
