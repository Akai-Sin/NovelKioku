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
  position: number;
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
    const current = container.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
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
        <h2 id="chapter-list-title">Danh sách chương</h2>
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
              <small>Chương {number}</small>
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

export function ChapterIndex({
  titles,
  root,
  sections = [],
}: {
  titles: string[];
  root: string;
  sections?: Group[];
}) {
  const { controls, matches, term, volume } = useChapterSearch(
    titles,
    sections,
  );
  const rows = new Map<Group | undefined, React.ReactNode[]>();
  for (const { number, title, group } of matches) {
    const list = rows.get(group) ?? [];
    list.push(
      <Destination
        className="row"
        key={number}
        href={root + "/chapter/" + number}
      >
        <ChapterNumber number={number} />
        <b>{title}</b>
        <span aria-hidden="true">→</span>
      </Destination>,
    );
    rows.set(group, list);
  }
  return (
    <>
      <div className="line">
        <h2>Danh sách chương</h2>
      </div>
      {controls}
      {sections.length
        ? sections.map((group) => (
            <VolumeSection
              key={group.id ?? "loose"}
              group={group}
              filtering={!!(term || volume)}
            >
              {rows.get(group)}
            </VolumeSection>
          ))
        : rows.get(undefined)}
    </>
  );
}

function VolumeSection({
  filtering,
  group,
  children,
}: {
  filtering: boolean;
  group: Group;
  children: React.ReactNode[] | undefined;
}) {
  const [expanded, setExpanded] = useState(true);
  if (!children) return null;
  const open = filtering || expanded;
  return (
    <section>
      <h3>
        <button
          className="volume-toggle"
          type="button"
          aria-expanded={open}
          disabled={filtering}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{group.title}</span>
          <small>{children.length} chương</small>
          {!filtering && <span aria-hidden="true">{open ? "−" : "+"}</span>}
        </button>
      </h3>
      <div hidden={!open}>{children}</div>
    </section>
  );
}
