import { useLayoutEffect, useRef, useState } from "react";
import { uniqueGenres, type Story } from "@/lib/story";
import { groups } from "@/lib/volumes";
import { Cover } from "./shelves";
import { StoryInfo } from "./classification";
import { Synopsis } from "./synopsis";
import { ChapterList } from "./chapter-list";
import { useReaderPreference } from "./reader-preference";
import { defaultSize, sizes } from "./reader-size";

// Never mount the public reader here: its navigation and progress writes are durable.
export function StoryPreview({
  story,
  cover,
  art,
  selected,
  dismiss,
}: {
  story: Story;
  cover: string | undefined;
  art: number;
  selected: number;
  dismiss: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const reader = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(selected);
  const [list, showList] = useState(false);
  const preference = useReaderPreference();
  const [size, resize] = useState(preference.size ?? defaultSize);
  const { chapters, discovery } = story;
  const chapter = chapters[index];
  const volume = story.volumes?.find((v) => v.id === chapter?.volume);
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const previousIndex = useRef(index);
  useLayoutEffect(() => {
    if (index === previousIndex.current) return;
    previousIndex.current = index;
    reader.current?.focus({ preventScroll: true });
    reader.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [index]);
  function move(number: number) {
    setIndex(number - 1);
  }
  const previous = index > 0 && (
    <button type="button" className="btn previous" onClick={() => move(index)}>
      Chương trước
    </button>
  );
  const next = index + 1 < chapters.length && (
    <button type="button" className="btn next" onClick={() => move(index + 2)}>
      Chương sau
    </button>
  );
  return (
    <dialog
      ref={panel}
      className="story-preview"
      aria-labelledby="preview-title"
      onClose={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="preview-bar">
        <strong id="preview-title">Xem trước riêng tư</strong>
        <button
          type="button"
          className="control"
          onClick={() => panel.current?.close()}
        >
          Đóng
        </button>
      </div>
      <div className="preview-scroll">
        <div className="detail">
          <Cover book={{ art, cover }} />
          <div className="detail-copy">
            <small>{chapters.length} CHƯƠNG</small>
            <h1>{story.title.trim() || "Chưa đặt tên truyện"}</h1>
            <StoryInfo
              value={
                discovery
                  ? { ...discovery, genres: uniqueGenres(discovery.genres) }
                  : undefined
              }
            />
          </div>
        </div>
        <Synopsis text={story.summary} />
        <article ref={reader} tabIndex={-1}>
          <div className="chapter-heading">
            {story.volumes?.length ? (
              <strong>{volume?.title ?? "Chưa phân tập"}</strong>
            ) : null}
            <div className="tools chapter-navigation chapter-top">
              {previous}
              <small>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => showList(true)}
                >
                  Chương {index + 1}
                </button>
              </small>
              {next}
            </div>
            <h1>{chapter?.title.trim() || "Chưa đặt tên chương"}</h1>
          </div>
          <label className="tools reader-size">
            Cỡ chữ
            <select
              value={size}
              onChange={(event) => resize(event.currentTarget.value)}
            >
              {sizes.map((value) => (
                <option key={value} value={value}>
                  {value} px
                </option>
              ))}
            </select>
          </label>
          <div className={"reader-size-" + size}>
            <p className="story-text">{chapter?.text || "Chưa có nội dung."}</p>
          </div>
          <div className="tools chapter-navigation chapter-bottom">
            {previous}
            <button
              type="button"
              className="control"
              aria-haspopup="dialog"
              onClick={() => showList(true)}
            >
              Danh sách chương
            </button>
            {next}
          </div>
        </article>
      </div>
      {list && (
        <ChapterList
          titles={chapters.map((c) => c.title.trim() || "Chưa đặt tên chương")}
          sections={
            story.volumes?.length
              ? groups(chapters, story.volumes).filter((g) => g.count)
              : []
          }
          position={index + 1}
          pick={move}
          dismiss={() => showList(false)}
        />
      )}
    </dialog>
  );
}
