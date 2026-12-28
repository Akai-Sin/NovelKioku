import type { Story } from "./story.ts";
export type Chapters = Story["chapters"];
export function checkText(value: string) {
  if (
    !value.isWellFormed() ||
    /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\u0000\ufffd]/u.test(
      value,
    )
  )
    throw new Error("Hãy kiểm tra mã hóa và chỉ nhập bản tiếng Việt.");
}
const heading =
  /^(?:(?:chương|hồi|phần|quyển|chapter)\s+(?:\d+(?:[.,]\d+)?|[ivxlcdm]+)(?=$|[\s.:–—-])|(?:mở đầu|lời mở đầu|kết truyện|ngoại truyện|lời kết)(?:$|[\s.:–—-]))/iu;
export function splitChapters(
  text: string,
  fallback: string,
  singleTitle?: string,
): Chapters {
  checkText(text);
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const chapters: Chapters = [];
  let title = "",
    start = 0;
  function flush(end: number) {
    const body = lines.slice(start, end).join("\n");
    if (body.trim() || title)
      chapters.push({
        title:
          title ||
          (end < lines.length && fallback === "Chương 1"
            ? "Lời dẫn"
            : singleTitle || fallback),
        text: body,
      });
  }
  for (const [i, line] of lines.entries()) {
    const label = line.trim().replace(/^#{1,6}\s+/, "");
    if (!heading.test(label)) continue;
    flush(i);
    title = label;
    start = i + 1;
  }
  flush(lines.length);
  return chapters;
}

type Matches = { existing: number[]; incoming: number[] };
export type Conflict = {
  title: Matches;
  body: Matches;
  invalid: boolean;
  target?: number;
  sharedTarget?: boolean;
};

export function conflicts(
  incoming: Chapters,
  current: Chapters,
  included?: boolean[],
) {
  const titles = new Map<string, Matches>(),
    bodies = new Map<string, Matches>();
  function add(
    index: Map<string, Matches>,
    value: string,
    source: keyof Matches,
    i: number,
  ) {
    const key = value
      .normalize("NFC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    let group = index.get(key);
    if (!group) {
      group = { existing: [], incoming: [] };
      index.set(key, group);
    }
    group[source].push(i);
    return group;
  }
  for (const [i, c] of current.entries()) {
    add(titles, c.title, "existing", i);
    add(bodies, c.text, "existing", i);
  }
  const result = new Map<number, Conflict>();
  for (const [i, c] of incoming.entries()) {
    if (included && !included[i]) continue;
    result.set(i, {
      title: add(titles, c.title, "incoming", i),
      body: add(bodies, c.text, "incoming", i),
      invalid: !c.title.trim() || !c.text.trim() || c.title.length > 120,
    });
  }
  // Keep shared buckets even for thousands of identical chapters.
  const targets = new Map<number, Conflict>();
  for (const [i, row] of result) {
    const { title, body } = row;
    if (row.invalid || title.incoming.length > 1 || body.incoming.length > 1)
      continue;
    const a = title.existing[0],
      b = body.existing[0];
    const target = a ?? b;
    if (target === undefined) {
      result.delete(i);
      continue;
    }
    if (
      title.existing.length > 1 ||
      body.existing.length > 1 ||
      (a !== undefined && b !== undefined && a !== b)
    )
      continue;
    const prior = targets.get(target);
    if (prior) {
      delete prior.target;
      prior.sharedTarget = true;
      row.sharedTarget = true;
    } else {
      row.target = target;
      targets.set(target, row);
    }
  }
  return result;
}
