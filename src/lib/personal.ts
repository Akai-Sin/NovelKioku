import { isReading, type Reading } from "./reader-sync.ts";
import { record, storyId } from "./story.ts";
export type Collection = { name: string; books: number[] };
export type Personal = {
  revision: number;
  favorites: number[];
  collections: Collection[];
};
export const emptyPersonal: Personal = {
  revision: 0,
  favorites: [],
  collections: [],
};
export function collectionKey(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}
function ids(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every(
      (id: unknown) =>
        storyId(id) ||
        (typeof id === "number" &&
          Number.isInteger(id) &&
          id >= 1001 &&
          id <= 1006),
    ) &&
    new Set(value).size === value.length
  );
}
export function validPersonal(value: unknown): value is Personal {
  if (
    !record(value) ||
    Object.keys(value).sort().join() !== "collections,favorites,revision" ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0 ||
    !ids(value.favorites) ||
    !Array.isArray(value.collections)
  )
    return false;
  const seen = new Set<string>();
  for (const row of value.collections) {
    if (
      !record(row) ||
      Object.keys(row).sort().join() !== "books,name" ||
      typeof row.name !== "string" ||
      !row.name.isWellFormed() ||
      row.name.length > 80 ||
      row.name.includes("\0") ||
      !ids(row.books)
    )
      return false;
    const key = collectionKey(row.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
export function toggleId(ids: number[], id: number) {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [id, ...ids];
}
export type PersonalView = {
  scope?: string;
  reading?: Reading;
  reader: string | null;
  data: Personal;
};
export function validView(value: unknown): value is PersonalView {
  return (
    record(value) &&
    (value.reading === undefined || isReading(value.reading)) &&
    (value.scope === undefined ||
      value.scope === "" ||
      (typeof value.scope === "string" &&
        /^[0-9a-f]{32}$/.test(value.scope))) &&
    (value.reader === null ||
      (typeof value.reader === "string" &&
        /^[a-z0-9_]{3,32}$/.test(value.reader))) &&
    validPersonal(value.data)
  );
}
