import { useLayoutEffect, useRef, useState } from "react";
import type { Story } from "@/lib/story";
import { groups } from "@/lib/volumes";
import { account } from "./account";
import { useChapterSearch } from "./chapter-search";
import type { ExportOptions } from "./export-file";

type Props = {
  id: number;
  version: string;
  book: Story;
  cover: string | undefined;
  disabled: boolean;
  dirty: boolean;
};
type Picker = (options: {
  suggestedName: string;
}) => Promise<FileSystemFileHandle>;

export function ExportBook(props: Props) {
  const [open, show] = useState(false);
  return (
    <div className="chapter-removal export-book">
      <button
        type="button"
        className="control"
        disabled={props.disabled || props.dirty}
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        Xuất truyện
      </button>
      {props.dirty && <small>Lưu thay đổi trước khi xuất.</small>}
      {open && <ExportDialog {...props} close={() => show(false)} />}
    </div>
  );
}

function ExportDialog({
  id,
  version,
  book,
  cover,
  close,
}: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef<AbortController | null>(null);
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [format, choose] = useState<ExportOptions["format"]>("epub");
  const [metadata, info] = useState(true);
  const [contents, toc] = useState(true);
  const [image, embed] = useState(true);
  const [scope, setScope] = useState("all");
  const [selected, select] = useState(new Set<number>());
  const [page, go] = useState(0);
  const sections = book.volumes?.length
    ? groups(book.chapters, book.volumes).filter((g) => g.count)
    : [];
  const search = useChapterSearch(
    book.chapters.map((c) => c.title),
    sections,
  );
  const group = sections.find((g) => (g.id ?? "loose") === scope);
  const count =
    scope === "all"
      ? book.chapters.length
      : scope === "custom"
        ? selected.size
        : (group?.count ?? 0);
  useLayoutEffect(() => {
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    return () => running.current?.abort();
  }, []);
  async function download() {
    if (!count || running.current) return;
    const task = new AbortController();
    running.current = task;
    lock(true);
    warn("");
    const { signal } = task;
    let file: FileSystemWritableFileStream | undefined;
    const chunks: Blob[] = [];
    async function authorize() {
      const reply = await account({ action: "exportCheck", book: id, version });
      if (!reply.ok || (await reply.json())?.allowed !== true)
        throw new Error();
      signal.throwIfAborted();
    }
    try {
      const chapters = group
        ? book.chapters.slice(group.start, group.start + group.count)
        : scope === "custom"
          ? book.chapters.filter((_, i) => selected.has(i))
          : book.chapters;
      const name =
        "NovelKioku - " +
        Array.from(book.title.replace(/[\\/:*?"<>|\p{Cc}]/gu, "-"))
          .slice(0, 55)
          .join("") +
        "." +
        format;
      const picker = (window as Window & { showSaveFilePicker?: Picker })
        .showSaveFilePicker;
      const large =
        chapters.reduce((size, c) => size + c.text.length, 0) > 8 * 1024 * 1024;
      const target =
        large && picker
          ? await picker.call(window, { suggestedName: name })
          : undefined;
      await authorize();
      const { writeBook } = await import("./export-file");
      signal.throwIfAborted();
      if (target) file = await target.createWritable();
      const options = {
        format,
        metadata,
        contents,
        ...(format === "epub" && image && cover ? { cover } : {}),
      };
      await writeBook(
        { ...book, chapters },
        options,
        async (chunk) => {
          if (file) await file.write(new Uint8Array(chunk));
          else chunks.push(new Blob([new Uint8Array(chunk)]));
        },
        signal,
      );
      await authorize();
      if (file) {
        await file.close();
        file = undefined;
      } else {
        const link = document.createElement("a");
        const url = URL.createObjectURL(
          new Blob(chunks, {
            type:
              format === "epub"
                ? "application/epub+zip"
                : "text/plain;charset=utf-8",
          }),
        );
        try {
          link.href = url;
          link.download = name;
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      }
      dialog.current?.close();
    } catch (e) {
      if (
        !signal.aborted &&
        !(e instanceof DOMException && e.name === "AbortError")
      )
        warn(
          "Không thể xuất. Kiểm tra quyền truy cập, bản đã lưu, nội dung tiếng Việt và dung lượng thiết bị.",
        );
    } finally {
      chunks.length = 0;
      await file?.abort().catch(() => undefined);
      running.current = null;
      lock(false);
    }
  }
  return (
    <dialog
      className="batch-edit export-dialog"
      ref={dialog}
      aria-labelledby="export-heading"
      onClose={close}
      onCancel={() => running.current?.abort()}
    >
      <h2 id="export-heading">Xuất truyện</h2>
      <p>Tệp không mã hóa. Hãy lưu ở nơi riêng tư.</p>
      <fieldset disabled={busy}>
        <label>
          Định dạng
          <select
            value={format}
            onChange={(e) => choose(e.target.value === "txt" ? "txt" : "epub")}
          >
            <option value="epub">EPUB</option>
            <option value="txt">TXT · UTF-8</option>
          </select>
        </label>
        <label>
          Phạm vi
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">Toàn bộ truyện</option>
            {sections.map((g) => (
              <option key={g.id ?? "loose"} value={g.id ?? "loose"}>
                {g.title} · {g.count} chương
              </option>
            ))}
            <option value="custom">Chọn từng chương</option>
          </select>
        </label>
        {scope === "custom" && (
          <>
            <div onChange={() => go(0)}>{search.controls}</div>
            <div className="tools">
              <button
                className="control"
                type="button"
                onClick={() =>
                  select(
                    new Set([
                      ...selected,
                      ...search.matches.map((m) => m.number - 1),
                    ]),
                  )
                }
              >
                Chọn tất cả kết quả
              </button>
              <button
                className="control"
                type="button"
                onClick={() => select(new Set())}
              >
                Bỏ chọn tất cả
              </button>
            </div>
            <div className="batch-list" key={page}>
              {search.matches
                .slice(page * 50, page * 50 + 50)
                .map(({ number, title }) => (
                  <label key={number}>
                    <input
                      type="checkbox"
                      checked={selected.has(number - 1)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(number - 1);
                        else next.delete(number - 1);
                        select(next);
                      }}
                    />
                    {number} · {title}
                  </label>
                ))}
            </div>
            {search.matches.length > 50 && (
              <div className="tools">
                <button
                  type="button"
                  className="control"
                  disabled={!page}
                  onClick={() => go(page - 1)}
                >
                  Trang trước
                </button>
                <span>
                  {page + 1} / {Math.ceil(search.matches.length / 50)}
                </span>
                <button
                  type="button"
                  className="control"
                  disabled={(page + 1) * 50 >= search.matches.length}
                  onClick={() => go(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={metadata}
            onChange={(e) => info(e.target.checked)}
          />
          Kèm thông tin truyện
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={contents}
            onChange={(e) => toc(e.target.checked)}
          />
          Thêm trang mục lục
        </label>
        {format === "epub" && cover && (
          <label className="check">
            <input
              type="checkbox"
              checked={image}
              onChange={(e) => embed(e.target.checked)}
            />
            Kèm ảnh bìa
          </label>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <button
          className="control"
          type="button"
          onClick={() => {
            running.current?.abort();
            dialog.current?.close();
          }}
        >
          Hủy
        </button>
        <button
          className="btn"
          type="button"
          disabled={busy || !count}
          onClick={() => void download()}
        >
          Tải {format.toUpperCase()} · {count} chương
        </button>
      </div>
    </dialog>
  );
}
