import { arrange, identify, type Chapter, type Volume } from "./volumes.ts";

export type BatchEdit =
  | { kind: "number" | "move"; value: string }
  | { kind: "prefix" | "suffix"; value: string; find?: string }
  | { kind: "replace"; find: string; value: string };

export function batchEdit(
  source: Chapter[],
  volumes: Volume[],
  selected: Set<number>,
  edit: BatchEdit,
) {
  if (
    !selected.size ||
    [...selected].some((i) => !Number.isInteger(i) || !source[i])
  )
    return "Hãy chọn chương cần sửa.";
  const { value } = edit;
  let next = Number(value);
  if (
    edit.kind === "number" &&
    (!/^\d+$/.test(value) || !Number.isSafeInteger(next + (selected.size - 1)))
  )
    return "Nhập số bắt đầu hợp lệ.";
  if (edit.kind === "move" && value && !volumes.some((v) => v.id === value))
    return "Tập không tồn tại.";
  if (edit.kind === "replace" && !edit.find) return "Nhập nội dung cần tìm.";
  const changed = identify(source).map((chapter, i): Chapter => {
    if (!selected.has(i)) return chapter;
    const copy: Chapter = { ...chapter };
    switch (edit.kind) {
      case "move":
        if (value) copy.volume = value;
        else delete copy.volume;
        break;
      case "number": {
        const rest = copy.title
          .trim()
          .replace(
            /^(?:chương\s+\d+(?=\s|[:–—-]|\.(?!\d)|$)|\d+(?=\s*[:–—-]|\.(?!\d)|$))\s*[:.–—-]?\s*/iu,
            "",
          );
        copy.title = "Chương " + next++ + (rest ? ": " + rest : "");
        break;
      }
      case "prefix":
        if (!edit.find || copy.title.startsWith(edit.find))
          copy.title = value + copy.title.slice(edit.find?.length ?? 0);
        break;
      case "suffix":
        if (!edit.find || copy.title.endsWith(edit.find))
          copy.title =
            copy.title.slice(0, copy.title.length - (edit.find?.length ?? 0)) +
            value;
        break;
      case "replace":
        copy.title = copy.title.replaceAll(edit.find, () => value);
        break;
    }
    return copy;
  });
  const chapters = arrange(changed, volumes);
  const positions = new Map(chapters.map((c, i) => [c, i]));
  const order: number[] = [];
  const changes = [];
  for (const [i, before] of source.entries()) {
    const after = changed[i];
    const index = after && positions.get(after);
    if (!after || index === undefined) return "Hãy kiểm tra lại các tập.";
    order.push(index);
    if (
      before.title !== after.title &&
      (!after.title.trim() ||
        after.title.length > 120 ||
        !after.title.isWellFormed() ||
        after.title.includes("\0"))
    )
      return (
        "Tiêu đề chương " + (i + 1) + " phải có từ 1 đến 120 ký tự hợp lệ."
      );
    if (
      i !== index ||
      before.title !== after.title ||
      before.volume !== after.volume
    )
      changes.push({ from: i + 1, to: index + 1, before, after });
  }
  if (!changes.length) return "Không có thay đổi.";
  return { chapters, order, changes };
}
