"use client";
import { useEffect, useRef, useState } from "react";
import { editorSizeCookie, sizes, validSize } from "./reader-size";
import { transfer } from "@/lib/story-transfer";
import { Classification } from "./classification";
import { StoryPreview } from "./story-preview";
import { ExportBook } from "./export-book";
import { ImportBook } from "./import-book";
import {
  arrange,
  groups,
  identify,
  type Volume,
  type Chapter,
} from "@/lib/volumes";
import { VolumeEditor } from "./volume-editor";
import { useChapterSearch } from "./chapter-search";
import { BatchEditor } from "./batch-editor";
import { ChapterOrder } from "./chapter-order";
import { Cover } from "./shelves";
import {
  unclassified,
  uniqueGenres,
  maxCoverBytes,
  edition,
  story,
  storyId,
  record,
  type Story,
} from "@/lib/story";
import { isRevisionId } from "@/shared/revision-values";
import { useMember, account } from "./account";
import { EraseStory } from "./erase-story";
import { Destination } from "./destination";

const blank = () => ({ title: "", text: "" });
const empty: Story = {
  title: "",
  summary: "",
  visible: true,
  chapters: [blank()],
};

export function Author({
  id,
  initialSize,
}: {
  id?: number;
  initialSize: string | undefined;
}) {
  const [fontSize, setFontSize] = useState(validSize(initialSize) ?? "19");
  const member = useMember();
  const name = typeof member === "object" ? member.name : null;
  const initial =
    typeof member === "object" && id && member.edition?.id === id
      ? member.edition
      : undefined;
  const [author, bind] = useState(initial && name ? name : "");
  const [data, set] = useState<Story>(() =>
    initial
      ? {
          title: initial.title,
          discovery: initial.discovery ?? unclassified,
          summary: initial.summary,
          visible: initial.visible,
          chapters: identify(initial.chapters),
          ...(initial.volumes ? { volumes: initial.volumes } : {}),
        }
      : empty,
  );
  const [published, setPublished] = useState(initial?.visible ?? false);
  const [savedTitle, setSavedTitle] = useState(initial?.title ?? "");
  const [originalCover, setOriginalCover] = useState(initial?.cover);
  const [replacement, setReplacement] = useState<string | null>();
  const cover =
    replacement === undefined ? originalCover : (replacement ?? undefined);
  const [reading, setReading] = useState(false);
  const [coverError, setCoverError] = useState("");
  const [version, base] = useState<string | null>(initial?.version ?? null);
  const [selected, select] = useState(0);
  const chapterDialog = useRef<HTMLDialogElement>(null);
  const search = useChapterSearch(
    data.chapters.map((c) => c.title),
    data.volumes?.length ? groups(data.chapters, data.volumes) : [],
  );
  const inResults = search.matches.some((m) => m.number === selected + 1);
  const [removed, remember] = useState<
    { index: number; chapter: Story["chapters"][number] }[]
  >([]);
  const [batch, showBatch] = useState(false);
  const [history, recordBatch] = useState<
    {
      before: Chapter[];
      after: Chapter[];
      volumes: Volume[] | undefined;
      removed: typeof removed;
      selected: number;
    }[]
  >([]);
  const undo = history.at(-1);
  const lastRemoved = removed.at(-1);
  const [preview, showPreview] = useState(false);
  const [rights, confirm] = useState(false);
  const [error, message] = useState("");
  const [busy, saving] = useState(false);
  const [dirty, touch] = useState(false);
  const pending = useRef<{
    request: string;
    content: Story;
    draft: boolean;
  } | null>(null);
  const lock = useRef(false);
  const leaving = useRef(false);
  useEffect(() => {
    if (!name || author) return;
    let active = true;
    if (!id) return;
    void account({ action: "edit", book: id })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const item = edition(await r.json());
        if (!item || item.id !== id) throw new Error();
        if (active) {
          set({
            title: item.title,
            discovery: item.discovery ?? unclassified,
            summary: item.summary,
            chapters: identify(item.chapters),
            ...(item.volumes ? { volumes: item.volumes } : {}),
            visible: item.visible,
          });
          setSavedTitle(item.title);
          setPublished(item.visible);
          setOriginalCover(item.cover);
          base(item.version);
          bind(name);
          message("");
        }
      })
      .catch(() => {
        if (active)
          message(
            "Không thể mở trình chỉnh sửa. Chỉ người đăng mới được quản lý truyện này.",
          );
      });
    return () => {
      active = false;
    };
  }, [id, name, author]);
  useEffect(() => {
    if (!dirty && !busy) return;
    function warn(event: BeforeUnloadEvent) {
      if (!leaving.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  const heading = id ? "Quản lý truyện" : "Đăng truyện";
  if (member === "pending" || (name && id && !author && !error))
    return (
      <section className="author" aria-busy="true">
        <Destination className="back" href="/library">
          ← Thư viện của tôi
        </Destination>
        <h1>{heading}</h1>
      </section>
    );
  if (!name)
    return (
      <section className="sheet">
        <h1>{heading}</h1>
        {member === "guest" || member === "visitor" ? (
          <>
            {dirty && (
              <p>
                Giữ tab này mở. Đăng nhập lại ở tab mới rồi quay lại để tiếp
                tục.
              </p>
            )}
            <p>Chỉ quản trị viên được đăng và quản lý truyện.</p>
            <a
              href="/login"
              className="btn"
              target={dirty ? "_blank" : "_self"}
              rel="noopener noreferrer"
            >
              Đăng nhập
            </a>
          </>
        ) : (
          <p role="alert">Chưa thể xác nhận tài khoản. Hãy thử lại sau.</p>
        )}
      </section>
    );
  if ((id || author) && author !== name)
    return (
      <section className="sheet">
        <h1>{heading}</h1>
        <p role="alert">
          {error || "Hãy đăng nhập lại bằng tài khoản ban đầu."}
        </p>
        <Destination href="/library" className="back">
          Về thư viện
        </Destination>
      </section>
    );
  const chapter = data.chapters[selected];
  if (!chapter) return null;
  const retained =
    data.chapters.length === 1 && !chapter.title && !chapter.text
      ? []
      : data.chapters;
  function update(change: Partial<Story>) {
    if (!author && name) bind(name);
    touch(true);
    message("");
    set({ ...data, ...change });
  }
  const volumes = data.volumes ?? [];
  const group = data.chapters.filter((c) => c.volume === chapter.volume);
  const selectedInGroup = group.indexOf(chapter);
  function regroup(next: Volume[], chapters: Chapter[], focus: Chapter) {
    const ordered = arrange(chapters, next);
    const index = ordered.indexOf(focus);
    // Removing a volume detaches its chapters, so the original object may no longer exist.
    if (index >= 0) select(index);
    else {
      const loose = chapters.filter(
        (c) => !next.some((v) => v.id === c.volume),
      );
      select(ordered.length - loose.length + loose.indexOf(focus));
    }
    update({ volumes: next, chapters: ordered });
  }
  function changeChapter(change: { title?: string; text?: string }) {
    update({
      chapters: data.chapters.map((c, i) =>
        i === selected ? { ...c, ...change } : c,
      ),
    });
  }
  function replaceCover(value: string | null | undefined) {
    setReplacement(value);
    setCoverError("");
    update({});
  }
  async function chooseCover(file: File) {
    if (
      file.size > maxCoverBytes ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setCoverError("Chọn ảnh JPG, PNG hoặc WebP tối đa 200 KB.");
      return;
    }
    setReading(true);
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === "string" ? resolve(reader.result) : reject();
        reader.onerror = () => reject();
        reader.readAsDataURL(file);
      });
      const image = new Image();
      image.src = src;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 24_000_000)
        throw new Error();
      replaceCover(src);
    } catch {
      setCoverError("Không đọc được ảnh. Chọn ảnh tĩnh tối đa 24 megapixel.");
    } finally {
      setReading(false);
    }
  }
  async function submit(draft = false) {
    if (lock.current || reading) return;
    const normalized = data.discovery
      ? {
          ...data,
          discovery: {
            ...data.discovery,
            genres: uniqueGenres(data.discovery.genres),
          },
        }
      : data;
    const ready = { ...normalized, chapters: identify(normalized.chapters) };
    if (!story(ready) || !rights) {
      message(
        "Nhập tên truyện, tiêu đề và nội dung từng chương, xác nhận quyền đăng.",
      );
      return;
    }
    if (
      pending.current &&
      (pending.current.content !== data || pending.current.draft !== draft)
    ) {
      message(
        "Lần lưu trước chưa rõ kết quả. Kiểm tra Truyện của tôi trước khi gửi bản khác.",
      );
      return;
    }
    const request = pending.current?.request ?? crypto.randomUUID();
    pending.current = { request, content: data, draft };
    const copy = draft && published;
    const payload = draft ? { ...ready, visible: false } : ready;
    const artwork = copy ? cover : replacement;
    lock.current = true;
    saving(true);
    message("");
    try {
      let result: Response | undefined;
      for await (const content of transfer(payload, artwork)) {
        result = await account({
          action: "publish",
          account: name,
          request,
          base: copy ? null : version,
          book: copy ? null : (id ?? null),
          content,
          ...(artwork === undefined || "part" in content
            ? {}
            : { cover: artwork }),
          rights: true,
        });
        if (result.status !== 202) break;
        await result.body?.cancel();
      }
      if (!result || result.status === 202) throw new Error();
      if (result.status === 422) {
        pending.current = null;
        setCoverError("Không thể xử lý ảnh bìa. Vui lòng chọn ảnh tĩnh khác.");
        return;
      }
      if (result.status === 409) {
        message(
          "Truyện đã được sửa ở tab khác. Bản của bạn vẫn ở đây. Hãy sao chép phần cần giữ trước khi tải lại.",
        );
        return;
      }
      if (result.status === 429) {
        pending.current = null;
        message(
          "Đã đạt giới hạn lưu trữ hoặc số lần lưu. Vui lòng thử lại sau.",
        );
        return;
      }
      if (result.status === 403) {
        pending.current = null;
        message("Chưa lưu. Kiểm tra tài khoản và quyền đăng truyện.");
        return;
      }
      if (!result.ok) throw new Error();
      const response: unknown = await result.json();
      if (
        !record(response) ||
        !storyId(response.id) ||
        !isRevisionId(response.version)
      )
        throw new Error();
      leaving.current = true;
      window.location.replace(
        draft
          ? "/import-novel/draft"
          : payload.visible
            ? "/novel/" + response.id
            : "/library",
      );
    } catch {
      message(
        "Chưa xác nhận được kết quả. Giữ nguyên nội dung và nhấn lại để thử cùng lần lưu.",
      );
    } finally {
      lock.current = false;
      saving(false);
    }
  }
  return (
    <section className="author">
      <Destination className="back" href="/library">
        ← Thư viện của tôi
      </Destination>
      <div className="line">
        <h1>{heading}</h1>
        <Destination className="back" href="/import-novel/draft">
          Bản nháp →
        </Destination>
      </div>
      {id && version && (
        <ExportBook
          id={id}
          version={version}
          book={data}
          cover={originalCover}
          disabled={busy || reading}
          dirty={dirty}
        />
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(!data.visible && !published);
        }}
      >
        <fieldset disabled={busy || reading}>
          <ImportBook
            current={retained}
            volumes={volumes}
            initialVolume={chapter.volume ?? ""}
            reading={setReading}
            apply={({ title, chapters, at }) => {
              update({
                title: data.title || title,
                chapters,
              });
              select(at);
              confirm(false);
            }}
          />
          <div className="cover-picker">
            <Cover book={{ art: (id ?? 0) % 6, cover }} />
            <div>
              <strong>Ảnh bìa</strong>
              <small id="cover-format">
                JPG, PNG, WebP · Tối đa 200 KB · Tỉ lệ 3:4
              </small>
              <div className="tools">
                <label className="btn">
                  {cover ? "Đổi ảnh bìa" : "Chọn ảnh bìa"}
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby="cover-format"
                    disabled={reading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void chooseCover(file);
                    }}
                  />
                </label>
                {cover && (
                  <button
                    type="button"
                    disabled={reading}
                    onClick={() => replaceCover(null)}
                  >
                    Dùng bìa mặc định
                  </button>
                )}
                {replacement !== undefined && (
                  <button
                    type="button"
                    disabled={reading}
                    onClick={() => replaceCover(undefined)}
                  >
                    Hoàn tác
                  </button>
                )}
              </div>
              {coverError && <p role="alert">{coverError}</p>}
            </div>
          </div>
          <label>
            Tên truyện
            <input
              required
              maxLength={120}
              value={data.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <Classification
            value={data.discovery ?? unclassified}
            change={(discovery) => update({ discovery })}
          />
          <label>
            Giới thiệu
            <textarea
              rows={3}
              maxLength={1200}
              value={data.summary}
              onChange={(e) => update({ summary: e.target.value })}
            />
          </label>
          <div className="line">
            <h2>Chương truyện</h2>
            <small>{data.chapters.length} chương</small>
          </div>
          <div className="tools volume-tools">
            <VolumeEditor
              volumes={volumes}
              chapters={data.chapters}
              apply={(next) => regroup(next, data.chapters, chapter)}
            />
            {volumes.length > 0 && (
              <label>
                Tập của chương {selected + 1}
                <select
                  value={chapter.volume ?? ""}
                  onChange={(e) => {
                    const changed = { ...chapter };
                    if (e.target.value) changed.volume = e.target.value;
                    else delete changed.volume;
                    regroup(
                      volumes,
                      data.chapters.map((c) => (c === chapter ? changed : c)),
                      changed,
                    );
                  }}
                >
                  <option value="">Chưa phân tập</option>
                  {volumes.map((v, i) => (
                    <option key={v.id} value={v.id}>
                      {i + 1} · {v.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {search.controls}
          <div className="tools chapter-tools">
            <select
              aria-label="Chọn chương"
              value={inResults ? selected : ""}
              onChange={(e) => select(Number(e.target.value))}
            >
              {!inResults && (
                <option value="" disabled>
                  Đang sửa chương {selected + 1} · Chọn kết quả
                </option>
              )}
              {search.matches.map(({ number, title }) => (
                <option key={number} value={number - 1}>
                  Chương {number} · {title || "Chưa đặt tên"}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="control"
              onClick={() => {
                const added = chapter.volume
                  ? { ...blank(), volume: chapter.volume }
                  : blank();
                regroup(volumes, [...data.chapters, added], added);
              }}
            >
              + Thêm chương
            </button>
            <ChapterOrder
              chapters={group}
              offset={selected - selectedInGroup}
              selected={selectedInGroup}
              apply={(chapters, index) => {
                const start = selected - selectedInGroup;
                const ordered = data.chapters.slice();
                chapters.forEach((c, i) => {
                  ordered[start + i] = c;
                });
                select(start + index);
                update({ chapters: ordered });
              }}
            />
            <button
              type="button"
              className="control remove-chapter"
              disabled={data.chapters.length === 1}
              aria-haspopup="dialog"
              aria-describedby="chapter-removal-note"
              onClick={() => chapterDialog.current?.showModal()}
            >
              Xóa chương
            </button>
          </div>
          <div className="tools batch-actions">
            <button
              type="button"
              className="control"
              aria-haspopup="dialog"
              onClick={() => showBatch(true)}
            >
              Sửa hàng loạt
            </button>
            {undo && (
              <button
                type="button"
                className="control"
                onClick={() => {
                  if (
                    (data.chapters !== undo.after ||
                      ((data.volumes?.length || undo.volumes?.length) &&
                        data.volumes !== undo.volumes)) &&
                    !window.confirm(
                      "Khôi phục danh sách chương và tập trước lần sửa hàng loạt? Các chỉnh sửa chương và tập sau đó cũng sẽ bị bỏ.",
                    )
                  )
                    return;
                  recordBatch(history.slice(0, -1));
                  remember(undo.removed);
                  select(undo.selected);
                  update({
                    chapters: undo.before,
                    volumes: undo.volumes ?? [],
                  });
                }}
              >
                Hoàn tác sửa hàng loạt
              </button>
            )}
          </div>
          <div className="chapter-history">
            <small id="chapter-removal-note" aria-live="polite">
              {removed.length
                ? `Đã bỏ ${removed.length} chương. Lưu truyện để áp dụng.`
                : data.chapters.length === 1
                  ? "Truyện cần ít nhất một chương."
                  : "Có thể hoàn tác trước khi lưu."}
            </small>
            <button
              type="button"
              disabled={!lastRemoved}
              aria-label="Hoàn tác xóa chương"
              onClick={() => {
                if (!lastRemoved) return;
                const chapters = data.chapters.slice();
                chapters.splice(lastRemoved.index, 0, lastRemoved.chapter);
                remember(removed.slice(0, -1));
                regroup(volumes, chapters, lastRemoved.chapter);
              }}
            >
              Hoàn tác
            </button>
          </div>
          <div className="chapter-removal">
            <dialog
              ref={chapterDialog}
              aria-labelledby="chapter-question"
              aria-describedby="chapter-effect"
            >
              <h2 id="chapter-question">Xóa chương {selected + 1}?</h2>
              <p>
                <strong>{chapter.title.trim() || "Chưa đặt tên"}</strong>
              </p>
              <p id="chapter-effect">
                Các chương sau sẽ được đánh số lại. Thay đổi chỉ có hiệu lực khi
                bạn lưu truyện.
              </p>
              <div className="tools">
                <button
                  type="button"
                  className="control"
                  onClick={() => chapterDialog.current?.close()}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="control erase-confirm"
                  onClick={() => {
                    if (
                      data.chapters.length <= 1 ||
                      !chapterDialog.current?.open
                    )
                      return;
                    chapterDialog.current.close();
                    const chapters = data.chapters.filter(
                      (_, index) => index !== selected,
                    );
                    remember([
                      ...removed.slice(-29),
                      { index: selected, chapter },
                    ]);
                    select(Math.min(selected, chapters.length - 1));
                    update({ chapters });
                  }}
                >
                  Xóa chương
                </button>
              </div>
            </dialog>
          </div>
          <label>
            Tiêu đề chương {selected + 1}
            <input
              required
              maxLength={120}
              value={chapter.title}
              onChange={(e) => changeChapter({ title: e.target.value })}
            />
          </label>
          <div className="editor-heading">
            <label htmlFor="chapter-content">Nội dung</label>
            <label className="reader-size">
              Cỡ chữ
              <select
                aria-label="Cỡ chữ soạn thảo"
                value={fontSize}
                onChange={(event) => {
                  const value = validSize(event.target.value);
                  if (!value) return;
                  setFontSize(value);
                  const secure =
                    location.protocol === "https:" ? "; Secure" : "";
                  try {
                    document.cookie = `${editorSizeCookie}=${value}; Path=/; Max-Age=34560000; SameSite=Lax${secure}`;
                  } catch {
                    // Keep the current selection when storage is blocked.
                  }
                }}
              >
                {sizes.map((size) => (
                  <option key={size} value={size}>
                    {size} px
                  </option>
                ))}
              </select>
            </label>
          </div>
          <textarea
            id="chapter-content"
            className={`body-copy reader-size-${fontSize}`}
            required
            rows={14}
            placeholder="Chỉ nhập bản dịch tiếng Việt"
            value={chapter.text}
            onChange={(e) => changeChapter({ text: e.target.value })}
          />
          <small>
            Nhấn Lưu nháp để lưu riêng tư. Thay đổi chưa lưu chỉ có trong tab
            này.
          </small>
          <label className="check">
            <input
              type="checkbox"
              checked={rights}
              onChange={(e) => confirm(e.target.checked)}
              required
            />
            Tôi có quyền đăng nội dung này và chỉ gửi bản tiếng Việt.
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={data.visible}
              onChange={(e) => update({ visible: e.target.checked })}
            />
            Công khai để mọi người đọc
          </label>
          <p>
            {data.visible
              ? "Người đọc không cần tài khoản."
              : "Chỉ bạn xem được truyện trong mục Bản nháp."}
          </p>
          {error && <p role="alert">{error}</p>}
          {published && (
            <p>Lưu nháp tạo bản sao riêng tư, giữ nguyên truyện công khai.</p>
          )}
          <button
            className="control preview-open"
            type="button"
            aria-haspopup="dialog"
            onClick={() => showPreview(true)}
          >
            Xem trước
          </button>
          <div className="tools save-story">
            <button
              type="button"
              className="control"
              disabled={busy || reading || !rights}
              onClick={() => void submit(true)}
            >
              Lưu nháp
            </button>
            {(data.visible || published) && (
              <button
                className="control"
                type="submit"
                aria-busy={busy}
                disabled={busy || reading || !rights}
              >
                {data.visible
                  ? id
                    ? "Cập nhật công khai"
                    : "Đăng công khai"
                  : "Lưu và ẩn truyện"}
              </button>
            )}
          </div>
        </fieldset>
      </form>
      {batch && (
        <BatchEditor
          chapters={data.chapters}
          volumes={volumes}
          close={() => showBatch(false)}
          apply={({ chapters, order }) => {
            recordBatch([
              ...history,
              {
                before: data.chapters,
                after: chapters,
                volumes: data.volumes,
                removed,
                selected,
              },
            ]);
            select(order[selected] ?? selected);
            update({ chapters });
          }}
        />
      )}
      {preview && (
        <StoryPreview
          story={data}
          cover={cover}
          art={(id ?? 0) % 6}
          selected={selected}
          dismiss={() => showPreview(false)}
        />
      )}
      {id && version && (
        <EraseStory
          book={id}
          version={version}
          title={savedTitle}
          name={name}
          disabled={busy || reading}
          dirty={dirty}
          onDone={() => {
            leaving.current = true;
          }}
        />
      )}
    </section>
  );
}
