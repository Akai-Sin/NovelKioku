"use client";
import { useLayoutEffect, useRef, useState } from "react";
import {
  conflicts,
  splitChapters,
  checkText,
  type Chapters,
} from "@/lib/split-chapters";

type Plan = { title: string; chapters: Chapters };
export function ImportBook({
  current,
  apply,
  reading,
}: {
  current: Chapters;
  apply: (plan: Plan) => void;
  reading: (locked: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, show] = useState<Plan & { issue: string }>();
  const [selected, select] = useState(0);
  const [error, message] = useState("");
  useLayoutEffect(() => {
    if (plan) dialog.current?.showModal();
  }, [plan]);
  async function open(file: File) {
    message("");
    if (!/\.(txt|epub)$/i.test(file.name) || file.size > 64 * 1024 * 1024) {
      message("Chọn tệp TXT hoặc EPUB tối đa 64 MiB mỗi lần nhập.");
      return;
    }
    reading(true);
    try {
      const title = file.name.replace(/\.[^.]+$/, "").trim();
      let parsed: Plan;
      if (/\.txt$/i.test(file.name)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const encoding =
          bytes[0] === 255 && bytes[1] === 254
            ? "utf-16le"
            : bytes[0] === 254 && bytes[1] === 255
              ? "utf-16be"
              : "utf-8";
        parsed = {
          title,
          chapters: splitChapters(
            new TextDecoder(encoding, { fatal: true }).decode(bytes),
            "Chương 1",
          ),
        };
      } else parsed = await (await import("./epub")).epub(file);
      if (!parsed.chapters.length) throw new Error();
      const name = parsed.title || title;
      checkText(name);
      select(0);
      show({
        ...parsed,
        issue: conflicts(parsed.chapters, current),
        title: name.length <= 120 ? name : "",
      });
    } catch {
      message(
        "Không thể nhập. Kiểm tra tệp văn bản tiếng Việt UTF-8/UTF-16 hoặc EPUB không khóa, tối đa 64 MiB văn bản giải nén.",
      );
    } finally {
      reading(false);
    }
  }
  const issue = plan?.issue;
  return (
    <div className="chapter-removal book-import">
      <input
        ref={input}
        hidden
        type="file"
        accept=".txt,.epub"
        aria-label="Tệp truyện"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void open(file);
        }}
      />
      <button
        className="control"
        type="button"
        onClick={() => input.current?.click()}
      >
        Nhập TXT/EPUB
      </button>
      {error && <p role="alert">{error}</p>}
      {plan && (
        <dialog
          aria-labelledby="import-heading"
          ref={dialog}
          onClose={() => show(undefined)}
        >
          <h2 id="import-heading">Xem trước · {plan.chapters.length} chương</h2>
          <p>{plan.title}</p>
          <label>
            Chương trong tệp
            <select
              value={selected}
              onChange={(e) => select(Number(e.target.value))}
            >
              {plan.chapters.map((c, i) => (
                <option key={i} value={i}>
                  {i + 1} · {c.title}
                </option>
              ))}
            </select>
          </label>
          <div className="excerpt" tabIndex={0} key={selected}>
            {plan.chapters[selected]?.text}
          </div>
          {issue ? (
            <p role="alert">{issue}</p>
          ) : (
            <p>
              {current.length ? "Nối vào cuối truyện. " : ""}Kiểm tra bản tiếng
              Việt trước khi lưu.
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
              disabled={!!issue}
              onClick={() => {
                apply(plan);
                dialog.current?.close();
              }}
            >
              Thêm vào trình soạn
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
