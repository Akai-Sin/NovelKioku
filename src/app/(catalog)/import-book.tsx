"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { splitChapters, checkText, type Chapters } from "@/lib/split-chapters";
import { DuplicateReview, reason } from "./duplicate-review";
import { reviewBatch, insertionRange } from "@/lib/batch-import";
import type { Volume } from "@/lib/volumes";

type Source = { title: string; chapters: Chapters };
type Batch = { chapters: Chapters; files: { name: string; title: string }[] };
type Props = {
  current: Chapters;
  volumes: Volume[];
  initialVolume: string;
  apply: (plan: Source & { at: number }) => void;
  reading: (locked: boolean) => void;
};

async function parse(file: File, multiple: boolean): Promise<Source> {
  if (!/\.(txt|epub)$/i.test(file.name) || file.size > 64 * 1024 * 1024)
    throw new Error();
  const title = file.name.replace(/\.[^.]+$/, "").trim();
  let parsed: Source;
  if (/\.txt$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const encoding =
      bytes[0] === 255 && bytes[1] === 254
        ? "utf-16le"
        : bytes[0] === 254 && bytes[1] === 255
          ? "utf-16be"
          : "utf-8";
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    const portable = text.startsWith("NovelKioku · TXT")
      ? (await import("./export-file")).readTextExport(text)
      : undefined;
    parsed = portable ?? {
      title,
      chapters: splitChapters(text, "Chương 1", multiple ? title : undefined),
    };
  } else parsed = await (await import("./epub")).epub(file);
  if (!parsed.chapters.length) throw new Error();
  const name = parsed.title || title;
  checkText(name);
  return { title: name.length <= 120 ? name : "", chapters: parsed.chapters };
}

export function ImportBook(props: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [plan, show] = useState<Batch>();
  const [error, message] = useState("");
  async function open(files: File[]) {
    message("");
    props.reading(true);
    const batch: Batch = { chapters: [], files: [] };
    let index = 0;
    try {
      for (const file of files) {
        index++;
        const source = await parse(file, files.length > 1);
        const origin = { name: file.name, title: source.title };
        for (const chapter of source.chapters) {
          batch.chapters.push(chapter);
          batch.files.push(origin);
        }
      }
      show(batch);
    } catch {
      message(
        "Không thể nhập tệp " +
          index +
          " / " +
          files.length +
          ". Chưa thêm chương nào. Kiểm tra TXT tiếng Việt UTF-8/UTF-16 hoặc EPUB không khóa, tối đa 64 MiB mỗi tệp và 64 MiB XML giải nén.",
      );
    } finally {
      props.reading(false);
    }
  }
  return (
    <div className="chapter-removal book-import">
      <input
        ref={input}
        hidden
        multiple
        type="file"
        accept=".txt,.epub"
        aria-label="Tệp truyện"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          if (files.length) void open(files);
        }}
      />
      <button
        className="control"
        type="button"
        onClick={() => input.current?.click()}
      >
        Nhập TXT/EPUB
      </button>
      <small>Chọn một hoặc nhiều tệp. Kiểm tra thứ tự trước khi thêm.</small>
      {error && <p role="alert">{error}</p>}
      {plan && <Review {...props} plan={plan} close={() => show(undefined)} />}
    </div>
  );
}

const pageSize = 25;
function Review({
  current,
  volumes,
  initialVolume,
  apply,
  plan,
  close,
}: Props & { plan: Batch; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [volume, setVolume] = useState(initialVolume);
  const { start, count } = insertionRange(current, volumes, volume);
  const [before, setBefore] = useState("");
  const at = before === "" ? start + count : Number(before);
  const [preview, view] = useState(0);
  const [included, include] = useState(() => plan.chapters.map(() => true));
  const [confirmed, setConfirmed] = useState(new Map<number, number>());
  const { issues, pending, added, replaced, prepare } = useMemo(
    () => reviewBatch(plan.chapters, current, included, confirmed),
    [plan.chapters, current, included, confirmed],
  );
  const chosen = added + replaced + pending.length;
  const issue = issues.get(preview);
  function toggle(i: number) {
    const next = included.slice();
    next[i] = !next[i];
    include(next);
    const retained = new Map(confirmed);
    retained.delete(i);
    setConfirmed(retained);
  }
  const page = Math.floor(preview / pageSize) * pageSize;
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog aria-labelledby="import-heading" ref={dialog} onClose={close}>
      <h2 id="import-heading">Thêm chương</h2>
      {volumes.length > 0 && (
        <label>
          Tập đích
          <select
            value={volume}
            onChange={(e) => {
              setVolume(e.target.value);
              setBefore("");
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
      {count > 0 && (
        <label>
          Vị trí chèn
          <select value={before} onChange={(e) => setBefore(e.target.value)}>
            <option value="">
              {volume
                ? "Cuối tập"
                : volumes.length
                  ? "Cuối nhóm chưa phân tập"
                  : "Cuối truyện"}
            </option>
            {current.slice(start, start + count).map((c, i) => (
              <option key={i} value={start + i}>
                Trước chương {start + i + 1} · {c.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="batch-bar">
        <strong>
          Đã chọn {chosen} / {plan.chapters.length}
        </strong>
        <button
          type="button"
          onClick={() => {
            include(plan.chapters.map(() => chosen !== plan.chapters.length));
            setConfirmed(new Map());
          }}
        >
          {chosen === plan.chapters.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
        </button>
      </div>
      {issues.size > 0 && (
        <label>
          Chương cần kiểm tra ({issues.size})
          <select
            value={issue ? preview : ""}
            onChange={(e) => view(Number(e.currentTarget.value))}
          >
            <option disabled value="">
              Chọn mục để so sánh
            </option>
            {Array.from(issues, ([i, row]) => (
              <option key={i} value={i}>
                {i + 1} ·{" "}
                {row.target !== undefined && confirmed.get(i) === row.target
                  ? "Đã xác nhận"
                  : reason(row)}{" "}
                · {plan.chapters[i]?.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {plan.chapters.length > pageSize && (
        <label>
          Nhóm chương
          <select value={page} onChange={(e) => view(Number(e.target.value))}>
            {Array.from(
              { length: Math.ceil(plan.chapters.length / pageSize) },
              (_, i) => (
                <option key={i} value={i * pageSize}>
                  {i * pageSize + 1} –{" "}
                  {Math.min((i + 1) * pageSize, plan.chapters.length)}
                </option>
              ),
            )}
          </select>
        </label>
      )}
      <div className="batch-list" key={"page-" + page}>
        {plan.chapters.slice(page, page + pageSize).map((chapter, n) => {
          const i = page + n;
          return (
            <div key={i}>
              <label>
                <input
                  type="checkbox"
                  aria-label={"Chọn chương " + (i + 1) + " · " + chapter.title}
                  checked={included[i]}
                  onChange={() => toggle(i)}
                />
              </label>
              <button
                type="button"
                aria-pressed={preview === i}
                onClick={() => view(i)}
              >
                {i + 1} · {chapter.title}
                <small>{plan.files[i]?.name}</small>
                {issues.has(i) && (
                  <small>
                    {confirmed.has(i) &&
                    issues.get(i)?.target === confirmed.get(i)
                      ? "Đã xác nhận"
                      : "Cần kiểm tra"}
                  </small>
                )}
              </button>
            </div>
          );
        })}
      </div>
      <p>Xem trước · {plan.chapters[preview]?.title}</p>
      <div className="excerpt" tabIndex={0} key={"excerpt-" + preview}>
        {plan.chapters[preview]?.text}
      </div>
      {issue && (
        <DuplicateReview
          key={"compare-" + preview}
          issue={issue}
          index={preview}
          current={current}
          incoming={plan.chapters}
          files={plan.files}
          confirmed={
            issue.target !== undefined &&
            confirmed.get(preview) === issue.target
          }
          confirm={() => {
            if (issue.target === undefined) return;
            const next = new Map(confirmed);
            if (next.get(preview) === issue.target) next.delete(preview);
            else next.set(preview, issue.target);
            setConfirmed(next);
          }}
          skip={() => {
            toggle(preview);
            view(pending.find((i) => i !== preview) ?? preview);
          }}
        />
      )}
      {pending.length > 0 ? (
        <p role="alert">
          Còn {pending.length} mục cần xử lý. Hãy so sánh hoặc bỏ qua trước khi
          thêm.
        </p>
      ) : (
        <p>
          {chosen
            ? "Thêm " +
              added +
              " · Thay " +
              replaced +
              " · Bỏ qua " +
              (plan.chapters.length - chosen) +
              ". Chỉ lưu khi bạn xác nhận trong trình soạn."
            : "Chọn ít nhất một chương."}
        </p>
      )}
      <div className="tools">
        <button
          type="button"
          className="control"
          onClick={() => dialog.current?.close()}
        >
          Hủy
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending.length > 0 || !chosen}
          onClick={() => {
            apply({
              title: plan.files[included.indexOf(true)]?.title ?? "",
              ...prepare(volumes, volume, at),
            });
            dialog.current?.close();
          }}
        >
          Thêm vào trình soạn
        </button>
      </div>
    </dialog>
  );
}
