import type { Chapter, Volume } from "./volumes.ts";
import { isRevisionId } from "../shared/revision-values.ts";
export function genreKey(name: string) {
  return name.trim().normalize("NFC").replace(/\s+/gu, " ").toLowerCase();
}
export function uniqueGenres(names: readonly string[]) {
  const seen = new Map<string, string>();
  for (const name of names) {
    const key = genreKey(name);
    if (key && !seen.has(key))
      seen.set(key, name.trim().normalize("NFC").replace(/\s+/gu, " "));
  }
  return [...seen.values()];
}
export const statuses = [
  "Đang tiến hành",
  "Hoàn thành",
  "Tạm ngưng",
  "Ngừng phát hành",
];
export type Discovery = { writer: string; genres: string[]; status: string };
export const unclassified: Discovery = { writer: "", genres: [], status: "" };
function discovery(value: unknown): Discovery | undefined {
  if (
    !record(value) ||
    Object.keys(value).sort().join() !== "genres,status,writer" ||
    !field(value.writer, 120, false) ||
    typeof value.status !== "string" ||
    (value.status !== "" &&
      value.status !== "Đang ra" &&
      !statuses.includes(value.status)) ||
    !Array.isArray(value.genres) ||
    !value.genres.every((g: unknown) => field(g, 480) && !g.includes(",")) ||
    value.genres.join(",").length > 480 ||
    uniqueGenres(value.genres).length !== value.genres.length
  )
    return;
  return {
    writer: value.writer.trim(),
    genres: uniqueGenres(value.genres),
    status: value.status === "Đang ra" ? "Đang tiến hành" : value.status,
  };
}
export type Story = {
  discovery?: Discovery;
  title: string;
  summary: string;
  chapters: Chapter[];
  volumes?: Volume[];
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
  firstPublished?: number;
  discovery?: Discovery;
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
function field(x: unknown, max: number | null, required = true): x is string {
  return (
    typeof x === "string" &&
    (max === null || x.length <= max) &&
    (!required || !!x.trim()) &&
    x.isWellFormed() &&
    !x.includes("\0")
  );
}
export function story(value: unknown): Story | undefined {
  if (
    !record(value) ||
    Object.keys(value).some(
      (k) =>
        ![
          "title",
          "summary",
          "visible",
          "discovery",
          "chapters",
          "volumes",
        ].includes(k),
    ) ||
    !field(value.title, 120) ||
    !field(value.summary, 1200, false) ||
    typeof value.visible !== "boolean" ||
    !Array.isArray(value.chapters) ||
    !value.chapters.length
  )
    return;
  const volumes: Volume[] = [];
  const ranks = new Map<string, number>();
  if (Object.hasOwn(value, "volumes")) {
    if (!Array.isArray(value.volumes)) return;
    for (const v of value.volumes) {
      if (
        !record(v) ||
        Object.keys(v).sort().join() !== "id,title" ||
        !isRevisionId(v.id) ||
        ranks.has(v.id) ||
        !field(v.title, 120)
      )
        return;
      ranks.set(v.id, volumes.length);
      volumes.push({ id: v.id, title: v.title.trim() });
    }
  }
  const seen = new Set<number>();
  let previous = -1;
  const chapters: Story["chapters"] = [];
  for (const c of value.chapters) {
    if (
      !record(c) ||
      Object.keys(c).some(
        (k) => !["title", "text", "id", "volume"].includes(k),
      ) ||
      !field(c.title, 120) ||
      !field(c.text, null)
    )
      return;
    const chapter: Chapter = { title: c.title, text: c.text };
    if (Object.hasOwn(c, "id")) {
      if (
        typeof c.id !== "number" ||
        !Number.isInteger(c.id) ||
        c.id < 0 ||
        c.id > 4294967295 ||
        seen.has(c.id)
      )
        return;
      seen.add(c.id);
      chapter.id = c.id;
    }
    let rank = volumes.length;
    if (Object.hasOwn(c, "volume")) {
      if (typeof c.volume !== "string") return;
      const position = ranks.get(c.volume);
      if (position === undefined) return;
      rank = position;
      chapter.volume = c.volume;
    }
    if (rank < previous) return;
    previous = rank;
    chapters.push(chapter);
  }
  if ((volumes.length || seen.size) && seen.size !== chapters.length) return;
  const meta = discovery(value.discovery);
  if (Object.hasOwn(value, "discovery") && !meta) return;
  const result = {
    ...(meta ? { discovery: meta } : {}),
    ...(value.volumes !== undefined ? { volumes } : {}),
    title: value.title,
    summary: value.summary,
    visible: value.visible,
    chapters,
  };
  return result;
}
function publicationOrder(a: Listing, b: Listing) {
  return (b.firstPublished ?? 0) - (a.firstPublished ?? 0) || b.id - a.id;
}

export function relatedStories(
  rows: readonly Listing[],
  current: number,
  genres: readonly string[],
) {
  const keys = new Set(genres.map(genreKey).filter(Boolean));
  if (!keys.size) return [];
  return rows
    .flatMap((row) => {
      if (!row.visible || row.erasing || row.id === current || !row.discovery)
        return [];
      const common = new Set(
        row.discovery.genres.map(genreKey).filter((key) => keys.has(key)),
      );
      return common.size ? [{ row, score: common.size }] : [];
    })
    .sort((a, b) => b.score - a.score || publicationOrder(a.row, b.row))
    .slice(0, 6)
    .map(({ row }) => row);
}

export function newestPublications(rows: readonly Listing[]) {
  const newest: Listing[] = [];
  for (const row of rows) {
    if (!row.visible || row.erasing) continue;
    const last = newest[5];
    if (last && publicationOrder(row, last) >= 0) continue;
    const index = newest.findIndex((prior) => publicationOrder(row, prior) < 0);
    if (index < 0) newest.push(row);
    else newest.splice(index, 0, row);
    if (newest.length > 6) newest.pop();
  }
  return newest;
}

export function shelfEntries(catalog: Listing[], ids?: number[]) {
  if (!ids) return { entries: catalog, unavailable: [] };
  const selected = new Set(ids);
  const entries = catalog.filter((row) => selected.has(row.id));
  const found = new Set(entries.map((row) => row.id));
  return {
    entries,
    unavailable: ids.filter((id) => id >= 10001 && !found.has(id)),
  };
}
export function listings(value: unknown): Listing[] {
  if (!Array.isArray(value)) throw new Error("CATALOG");
  return value.map((row) => {
    if (
      !record(row) ||
      !storyId(row.id) ||
      !field(row.title, 120) ||
      typeof row.count !== "number" ||
      row.count < 1 ||
      !Number.isSafeInteger(row.count) ||
      typeof row.visible !== "boolean"
    )
      throw new Error("CATALOG");
    const { firstPublished } = row;
    if (
      firstPublished != null &&
      (typeof firstPublished !== "number" ||
        !Number.isSafeInteger(firstPublished) ||
        firstPublished <= 0)
    )
      throw new Error("CATALOG");
    const meta = discovery(row.discovery);
    return {
      ...(meta ? { discovery: meta } : {}),
      ...(coverSource(row.cover, 9600) ? { cover: row.cover } : {}),
      ...(isRevisionId(row.erasing) ? { erasing: row.erasing } : {}),
      ...(firstPublished != null ? { firstPublished } : {}),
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
