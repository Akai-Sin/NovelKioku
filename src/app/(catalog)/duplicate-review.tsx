import { useState } from "react";
import type { Chapters, Conflict } from "@/lib/split-chapters";

export function reason(issue: Conflict) {
  const title =
    issue.title.incoming.length > 1 || issue.title.existing.length > 0;
  const body = issue.body.incoming.length > 1 || issue.body.existing.length > 0;
  return [
    issue.invalid ? "Chương không hợp lệ" : "",
    title && body
      ? "Trùng tiêu đề và nội dung"
      : title
        ? "Trùng tiêu đề"
        : body
          ? "Trùng nội dung"
          : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function DuplicateReview({
  issue,
  index,
  current,
  incoming,
  files,
  confirmed,
  confirm,
  skip,
}: {
  issue: Conflict;
  index: number;
  current: Chapters;
  incoming: Chapters;
  files: { name: string }[];
  confirmed: boolean;
  confirm: () => void;
  skip: () => void;
}) {
  const [selection, select] = useState("");
  const matches = new Map<string, string>();
  for (const [field, group] of [
    ["tiêu đề", issue.title],
    ["nội dung", issue.body],
  ] as const) {
    for (const source of ["existing", "incoming"] as const) {
      for (const i of group[source]) {
        if (source === "incoming" && i === index) continue;
        const key = source + "/" + i;
        const label =
          source === "existing"
            ? "Truyện · Chương " + (i + 1)
            : "Tệp · Mục " + (i + 1) + " · " + files[i]?.name;
        matches.set(
          key,
          matches.has(key)
            ? matches.get(key) + " và nội dung"
            : label + " · " + field,
        );
      }
    }
  }
  const selected = matches.has(selection)
    ? selection
    : matches.keys().next().value;
  const [source, id] = selected?.split("/") ?? [];
  const other = (source === "existing" ? current : incoming)[Number(id)];
  const target = issue.target;
  return (
    <div className="duplicate-review">
      <strong>{reason(issue)}</strong>
      {issue.invalid && <p>Cần nội dung và tiêu đề từ 1 đến 120 ký tự.</p>}
      {other && (
        <>
          <label>
            So sánh với
            <select
              value={selected}
              onChange={(e) => select(e.currentTarget.value)}
            >
              {Array.from(matches, ([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <b>{other.title}</b>
          <div className="excerpt" tabIndex={0} key={selected}>
            {other.text}
          </div>
        </>
      )}
      {target !== undefined ? (
        <label className="replace-choice">
          <input type="checkbox" checked={confirmed} onChange={confirm} />
          <span>
            Xác nhận thay chương {target + 1} trong trình soạn. Giữ nguyên tập
            và vị trí.
          </span>
        </label>
      ) : (
        !issue.invalid && (
          <p>
            {issue.sharedTarget
              ? "Nhiều mục cùng trỏ đến một chương. Chỉ giữ một mục."
              : issue.title.incoming.length > 1 ||
                  issue.body.incoming.length > 1
                ? "Bỏ chọn các mục trùng trong tệp để giữ bản bạn muốn."
                : "Khớp nhiều chương đang có. Hãy bỏ qua và kiểm tra lại tệp."}
          </p>
        )
      )}
      <button className="control" type="button" onClick={skip}>
        Bỏ qua mục này
      </button>
    </div>
  );
}
