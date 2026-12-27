import { record, storyId } from "./story.ts";

export type Mark = {
  readAt?: number;
  end?: 0 | 1;
  chapter: number;
  key: number;
  y: number;
  width: number;
  height: number;
  start: number;
  paragraph: number;
  offset: number;
  top: number;
};

export function validMark(m: unknown): m is Mark {
  if (!record(m)) return false;
  const { readAt, end, ...anchor } = m;
  if (
    readAt !== undefined &&
    (typeof readAt !== "number" || !Number.isSafeInteger(readAt) || readAt < 0)
  )
    return false;
  if (end !== undefined && end !== 0 && end !== 1) return false;
  return (
    Object.keys(anchor).sort().join() ===
      "chapter,height,key,offset,paragraph,start,top,width,y" &&
    Object.values(anchor).every(
      (v) =>
        typeof v === "number" &&
        Number.isSafeInteger(v) &&
        Math.abs(v) <= 4294967295,
    ) &&
    Number(m.chapter) > 0 &&
    Number(m.chapter) <= 2147483647 &&
    Number(m.key) >= 0 &&
    Number(m.y) >= 0 &&
    Number(m.paragraph) >= -1 &&
    Number(m.offset) >= 0
  );
}
export type Entry = { revision: number; value: Mark | string };
export type Reading = Record<string, Entry>;
export type Change = Entry & { book: number };
function isBook(book: unknown): book is number {
  return (
    storyId(book) ||
    (typeof book === "number" &&
      Number.isInteger(book) &&
      book >= 1001 &&
      book <= 1006)
  );
}

export type Removal = { books: number[]; all: boolean };
export function validRemoval(data: unknown): data is Removal {
  return (
    record(data) &&
    Object.keys(data).sort().join() === "all,books" &&
    typeof data.all === "boolean" &&
    Array.isArray(data.books) &&
    (data.all || data.books.length > 0) &&
    data.books.every(isBook) &&
    new Set(data.books).size === data.books.length
  );
}

export function validChange(data: unknown): data is Change {
  if (
    !record(data) ||
    Object.keys(data).sort().join() !== "book,revision,value"
  )
    return false;
  const { book, revision, value } = data;
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    return false;
  if (book === 0)
    return typeof value === "string" && /^(1[4-9]|[23][0-9]|40)$/.test(value);
  return (
    isBook(book) && validMark(value) && (book >= 10001 || value.chapter <= 2)
  );
}
export function isReading(data: unknown): data is Reading {
  return (
    record(data) &&
    Object.entries(data).every(
      ([id, entry]) =>
        String(Number(id)) === id &&
        record(entry) &&
        Object.keys(entry).length === 2 &&
        (validChange({ ...entry, book: Number(id) }) ||
          (entry.value === "removed" &&
            isBook(Number(id)) &&
            typeof entry.revision === "number" &&
            Number.isSafeInteger(entry.revision) &&
            entry.revision > 0)) &&
        entry.revision !== 0,
    )
  );
}
