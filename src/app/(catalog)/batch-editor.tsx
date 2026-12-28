import { useLayoutEffect, useRef, useState } from "react";
import { batchEdit, type BatchEdit } from "@/lib/batch-edit";
import { groups, type Chapter, type Volume } from "@/lib/volumes";
import { useChapterSearch } from "./chapter-search";

type Plan = Exclude<ReturnType<typeof batchEdit>, string>;
const actions = [
  ["number", "Đánh lại số chương"],
  ["prefix", "Sửa tiền tố"],
  ["suffix", "Sửa hậu tố"],
  ["replace", "Tìm và thay thế"],
  ["move", "Chuyển tập"],
] as const;

export function BatchEditor({
  chapters,
  volumes,
  apply,
  close,
}: {
  chapters: Chapter[];
  volumes: Volume[];
  apply: (plan: Plan) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [selected, choose] = useState(new Set<number>());
  const [kind, action] = useState<BatchEdit["kind"]>("number");
  const [value, input] = useState("1");
  const [find, query] = useState("");
  const [plan, review] = useState<Plan>();
  const [error, warn] = useState("");
  const [page, go] = useState(0);
  const { controls, matches, term, volume } = useChapterSearch(
    chapters.map((c) => c.title),
    volumes.length ? groups(chapters, volumes) : [],
  );
  const names = new Map(
    volumes.map((v, i) => [v.id, "Tập " + (i + 1) + " · " + v.title]),
  );
  function label(n: number, c: Chapter) {
    return [
      volumes.length ? (c.volume ? names.get(c.volume) : "Chưa phân tập") : "",
      "Chương " + n,
      c.title || "Chưa đặt tên",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  useLayoutEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
  }, []);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [page, plan, term, volume]);
  const count = plan ? plan.changes.length : matches.length;
  const start = page * 50;
  function prepare() {
    const result = batchEdit(
      chapters,
      volumes,
      selected,
      kind === "replace" || kind === "prefix" || kind === "suffix"
        ? { kind, find, value }
        : { kind, value },
    );
    if (typeof result === "string") {
      warn(result);
      return;
    }
    if (dialog.current) dialog.current.scrollTop = 0;
    review(result);
    go(0);
  }
  return (
    <div className="chapter-removal">
      <dialog
        className="batch-edit"
        ref={dialog}
        aria-labelledby="batch-heading"
        onClose={close}
        onChange={() => warn("")}
      >
        <h2 id="batch-heading">
          {plan ? "Kiểm tra thay đổi" : "Sửa hàng loạt"}
        </h2>
        {!plan && (
          <>
            <div onChange={() => go(0)}>{controls}</div>
            <div className="tools">
              <button
                type="button"
                className="control"
                onClick={() => {
                  choose(
                    new Set([...selected, ...matches.map((m) => m.number - 1)]),
                  );
                  warn("");
                }}
              >
                Chọn tất cả kết quả
              </button>
              <button
                type="button"
                className="control"
                onClick={() => {
                  choose(new Set());
                  warn("");
                }}
              >
                Bỏ chọn tất cả
              </button>
            </div>
          </>
        )}
        <p>
          {plan
            ? "Số chương thay đổi: " + count
            : "Đã chọn " + selected.size + " / " + chapters.length}
        </p>
        <div ref={list} className="batch-list">
          {plan
            ? plan.changes
                .slice(start, start + 50)
                .map(({ from, to, before, after }) => (
                  <div key={from}>
                    <div>Trước: {label(from, before)}</div>
                    <strong>Sau: {label(to, after)}</strong>
                  </div>
                ))
            : matches.slice(start, start + 50).map(({ number }) => {
                const index = number - 1;
                const chapter = chapters[index];
                return (
                  chapter && (
                    <label key={number}>
                      <input
                        type="checkbox"
                        checked={selected.has(index)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.currentTarget.checked) next.add(index);
                          else next.delete(index);
                          choose(next);
                        }}
                      />
                      {label(number, chapter)}
                    </label>
                  )
                );
              })}
        </div>
        {count > 50 && (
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
              {page + 1} / {Math.ceil(count / 50)}
            </span>
            <button
              type="button"
              className="control"
              disabled={start + 50 >= count}
              onClick={() => go(page + 1)}
            >
              Trang sau
            </button>
          </div>
        )}
        {!plan && (
          <>
            <label>
              Thao tác
              <select
                value={kind}
                onChange={(e) => {
                  const item = actions.find(
                    ([key]) => key === e.currentTarget.value,
                  );
                  if (item) {
                    action(item[0]);
                    query("");
                    input(item[0] === "number" ? "1" : "");
                  }
                }}
              >
                {actions.map(([key, title]) =>
                  key === "move" && !volumes.length ? null : (
                    <option key={key} value={key}>
                      {title}
                    </option>
                  ),
                )}
              </select>
            </label>
            {(kind === "replace" || kind === "prefix" || kind === "suffix") && (
              <label>
                {kind === "replace"
                  ? "Tìm trong tiêu đề"
                  : kind === "prefix"
                    ? "Tiền tố cũ (để trống để thêm)"
                    : "Hậu tố cũ (để trống để thêm)"}
                <input
                  autoComplete="off"
                  value={find}
                  maxLength={120}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
            )}
            {kind === "move" ? (
              <label>
                Tập đích
                <select value={value} onChange={(e) => input(e.target.value)}>
                  <option value="">Chưa phân tập</option>
                  {[...names].map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                {kind === "number"
                  ? "Số bắt đầu"
                  : kind === "replace"
                    ? "Thay bằng"
                    : kind === "prefix"
                      ? "Tiền tố mới"
                      : "Hậu tố mới"}
                <input
                  inputMode={kind === "number" ? "numeric" : "text"}
                  maxLength={120}
                  autoComplete="off"
                  value={value}
                  onChange={(e) => input(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="tools">
          <button
            type="button"
            className="control"
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          {plan ? (
            <>
              <button
                type="button"
                className="control"
                onClick={() => {
                  review(undefined);
                  go(0);
                }}
              >
                Quay lại
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  dialog.current?.close();
                  apply(plan);
                }}
              >
                Áp dụng vào trình soạn
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn"
              disabled={!selected.size}
              onClick={prepare}
            >
              Xem thay đổi
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}
