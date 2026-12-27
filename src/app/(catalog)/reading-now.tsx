"use client";

import { useState, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useLists, usePublicBooks } from "./account";
import { books } from "./books";
import { Destination } from "./destination";
import { useReaderPreference } from "./reader-preference";
import { chapterKey, loadMark, positionPrefix } from "./reading-position";
import { HistoryControls } from "./history-controls";
import { Cover } from "./shelves";

const samples = books.map((book) => ({
  id: Number(book.id),
  title: book.title,
  art: book.art,
  cover: undefined,
  count: book.chapters.length,
  keys: book.chapters.map(([title, ...paragraphs]) =>
    chapterKey(title, paragraphs.join("\n")),
  ),
}));

function subscribe(refresh: () => void) {
  function changed(event: StorageEvent) {
    if (event.key === null || event.key.startsWith(positionPrefix)) refresh();
  }
  window.addEventListener("storage", changed);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("pageshow", refresh);
  };
}

export function ReadingNow({ history = false }: { history?: boolean }) {
  const { cloud, waiting } = useReaderPreference();
  const scope = useLists().view?.scope ?? "";
  const catalog = usePublicBooks();
  const track = useRef<HTMLDivElement>(null);
  const [selected, select] = useState<number[] | null>(null);
  const items = [
    ...samples,
    ...catalog
      .filter((row) => row.visible && !row.erasing)
      .map((row) => ({
        id: row.id,
        title: row.title,
        count: row.count,
        art: row.id % 6,
        cover: row.cover,
        keys: undefined,
      })),
  ];
  // Only the account snapshot is available to server rendering. Guest anchors
  // stay in this browser. A primitive snapshot avoids redraws on tab return.
  function snapshot(server = false) {
    if (waiting || (server && !cloud)) return history ? "pending" : "";
    return items
      .flatMap(({ id, count, keys }, index) => {
        const mark = cloud ? cloud.mark(id) : loadMark(scope + "/novel/" + id);
        if (
          !mark ||
          (keys && mark.chapter > count) ||
          (!history && mark.end && mark.chapter === count)
        )
          return [];
        if (keys && keys[mark.chapter - 1] !== mark.key) return [];
        return [
          {
            index,
            cid: keys ? undefined : mark.key,
            chapter: mark.chapter,
            time: mark.readAt ?? 0,
          },
        ];
      })
      .sort((a, b) => b.time - a.time || a.index - b.index)
      .map(
        (row) =>
          row.index +
          "/" +
          row.chapter +
          (row.cid === undefined ? "" : "/" + row.cid),
      )
      .join(",");
  }
  const order = useSyncExternalStore(
    subscribe,
    () => snapshot(),
    () => snapshot(true),
  );
  useLayoutEffect(() => {
    const init = document.getElementById("nk-reading-init");
    if (order || !snapshot()) init?.removeAttribute("data-recent");
    return () => init?.removeAttribute("data-recent");
  });
  if (history)
    return (
      <section className="personal">
        <HistoryControls
          ids={
            order && order !== "pending"
              ? order
                  .split(",")
                  .flatMap(
                    (pair) => items[Number(pair.split("/")[0])]?.id ?? [],
                  )
              : []
          }
          selected={selected}
          select={select}
          scope={scope}
          cloud={cloud}
        />
        {order === "pending" ? null : order ? (
          <div className="reading-log">
            {order.split(",").map((pair) => {
              const [index, chapter, cid] = pair.split("/");
              const item = items[Number(index)];
              if (!item) return null;
              const mark = cloud
                ? cloud.mark(item.id)
                : loadMark(scope + "/novel/" + item.id);
              return (
                <div className="personal-row" key={item.id}>
                  {selected && (
                    <label className="history-choice">
                      <input
                        type="checkbox"
                        aria-label={"Chọn " + item.title}
                        checked={selected.includes(item.id)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...selected, item.id]
                              : selected.filter((id) => id !== item.id),
                          )
                        }
                      />
                    </label>
                  )}
                  <Destination
                    className="recent-item"
                    href={
                      "/novel/" +
                      item.id +
                      "/chapter/" +
                      chapter +
                      (cid ? "?cid=" + cid : "")
                    }
                  >
                    <Cover book={item} />
                    <span className="recent-text">
                      <strong>{item.title}</strong>
                      <small>
                        {Number(chapter) > item.count
                          ? "Đọc tiếp"
                          : `Chương ${chapter} / ${item.count}`}
                        {mark?.end && Number(chapter) === item.count
                          ? " · Đã đọc xong"
                          : ""}
                      </small>
                      {mark?.readAt ? (
                        <small>
                          {new Date(mark.readAt).toLocaleString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </small>
                      ) : null}
                    </span>
                    <span className="recent-arrow" aria-hidden="true">
                      →
                    </span>
                  </Destination>
                </div>
              );
            })}
          </div>
        ) : (
          !waiting && <p className="personal-empty">Bạn chưa đọc truyện nào.</p>
        )}
      </section>
    );
  if (!order) return <div className="recent-space" aria-hidden="true" />;
  function move(direction: number) {
    const row = track.current;
    if (row)
      row.scrollBy({
        left: direction * (row.clientWidth + 16),
        behavior: "instant",
      });
  }
  return (
    <section aria-labelledby="reading-now" className="recent">
      <div className="line">
        <h2 id="reading-now">Đang đọc</h2>
        <div className="recent-nav">
          <button
            type="button"
            aria-label="Xem truyện đang đọc trước"
            onClick={() => move(-1)}
          >
            ←
          </button>
          <button
            type="button"
            aria-label="Xem truyện đang đọc tiếp theo"
            onClick={() => move(1)}
          >
            →
          </button>
        </div>
      </div>
      <div className="recent-track" ref={track}>
        {order.split(",").map((pair) => {
          const [index, chapter, cid] = pair.split("/");
          const item = items[Number(index)];
          if (!item) return null;
          return (
            <Destination
              key={item.id}
              className="recent-item"
              href={
                "/novel/" +
                item.id +
                "/chapter/" +
                chapter +
                (cid ? "?cid=" + cid : "")
              }
            >
              <Cover book={item} />
              <span className="recent-text">
                <strong>{item.title}</strong>
                <small>
                  {Number(chapter) > item.count
                    ? "Đọc tiếp"
                    : `Chương ${chapter} / ${item.count}`}
                </small>
              </span>
              <span className="recent-arrow" aria-hidden="true">
                →
              </span>
            </Destination>
          );
        })}
      </div>
    </section>
  );
}
