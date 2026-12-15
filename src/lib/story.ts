import { isRevisionId } from "../shared/revision-values.ts";
export type Story = {
  title: string;
  summary: string;
  chapters: { title: string; text: string }[];
  visible: boolean;
};
export const maxCoverBytes = 200_000;
export function coverSource(value: unknown, max = 64000): value is string {
  return (
    typeof value === "string" &&
    value.length <= max &&
    /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}
export type Listing = {
  erasing?: string;
  cover?: string;
  id: number;
  title: string;
  count: number;
  visible: boolean;
};
export type Edition = Story & { id: number; version: string; cover?: string };
export const storyId = (n: unknown): n is number =>
  typeof n === "number" &&
  Number.isSafeInteger(n) &&
  n >= 10001 &&
  n <= 2147483647;
export function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function field(x: unknown, max: number, required = true): x is string {
  return (
    typeof x === "string" &&
    x.length <= max &&
    (!required || !!x.trim()) &&
    x.isWellFormed() &&
    !x.includes("\0")
  );
}
export function story(value: unknown): Story | undefined {
  if (
    !record(value) ||
    Object.keys(value).sort().join() !== "chapters,summary,title,visible" ||
    !field(value.title, 120) ||
    !field(value.summary, 1200, false) ||
    typeof value.visible !== "boolean" ||
    !Array.isArray(value.chapters) ||
    !value.chapters.length ||
    value.chapters.length > 30
  )
    return;
  const chapters: Story["chapters"] = [];
  for (const c of value.chapters) {
    if (
      !record(c) ||
      Object.keys(c).sort().join() !== "text,title" ||
      !field(c.title, 120) ||
      !field(c.text, 262144)
    )
      return;
    chapters.push({ title: c.title, text: c.text });
  }
  const result = {
    title: value.title,
    summary: value.summary,
    visible: value.visible,
    chapters,
  };
  return new TextEncoder().encode(JSON.stringify(result)).length <= 262144
    ? result
    : undefined;
}
export function listings(value: unknown): Listing[] {
  if (!Array.isArray(value) || value.length > 120) throw new Error("CATALOG");
  return value.map((row) => {
    if (
      !record(row) ||
      !storyId(row.id) ||
      !field(row.title, 120) ||
      typeof row.count !== "number" ||
      !Number.isInteger(row.count) ||
      row.count < 1 ||
      row.count > 30 ||
      typeof row.visible !== "boolean"
    )
      throw new Error("CATALOG");
    return {
      ...(coverSource(row.cover, 9600) ? { cover: row.cover } : {}),
      ...(isRevisionId(row.erasing) ? { erasing: row.erasing } : {}),
      id: row.id,
      title: row.title,
      count: row.count,
      visible: row.visible,
    };
  });
}
export function edition(value: unknown): Edition | undefined {
  if (!record(value) || !storyId(value.id) || !isRevisionId(value.version))
    return;
  const { id, version, cover, ...rest } = value;
  const parsed = story(rest);
  return parsed
    ? { ...parsed, id, version, ...(coverSource(cover) ? { cover } : {}) }
    : undefined;
}

export function publicationFields(data: Record<string, unknown>) {
  const required = [
    "action",
    "account",
    "base",
    "book",
    "content",
    "request",
    "rights",
  ];
  if (Object.hasOwn(data, "cover")) required.push("cover");
  return (
    data.action === "publish" &&
    Object.keys(data).length === required.length &&
    required.every((key) => Object.hasOwn(data, key))
  );
}
