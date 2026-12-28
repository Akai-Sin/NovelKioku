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
export function conflicts(incoming: Chapters, current: Chapters) {
  const key = (s: string) =>
    s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
  const titles = new Set(current.map((c) => key(c.title)));
  const bodies = new Set(current.map((c) => key(c.text)));
  for (const [i, c] of incoming.entries()) {
    const title = key(c.title),
      body = key(c.text);
    if (!title || !body || c.title.length > 120)
      return (
        "Kiểm tra chương " +
        (i + 1) +
        ". Cần nội dung và tiêu đề từ 1 đến 120 ký tự."
      );
    if (titles.has(title) || bodies.has(body))
      return (
        "Chương " +
        (i + 1) +
        " trùng tiêu đề hoặc nội dung. Kiểm tra lại trước khi nhập."
      );
    titles.add(title);
    bodies.add(body);
  }
  return "";
}
