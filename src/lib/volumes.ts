export type Volume = { id: string; title: string };
export type Chapter = {
  title: string;
  text: string;
  id?: number;
  volume?: string;
};
export type Group = {
  title: string;
  start: number;
  count: number;
  id?: string;
};

// Preserve the original numeric resume key when assigning identities to legacy chapters.
export function chapterKey(title: string, text: string) {
  let hash = 2166136261;
  for (const value of [title, text]) {
    for (let i = 0; i < value.length; i++) {
      hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
    }
    hash = Math.imul(hash ^ value.length, 16777619);
  }
  return hash >>> 0;
}
export const keyOf = (c: Chapter) => c.id ?? chapterKey(c.title, c.text);

export function identify(chapters: Chapter[]) {
  const used = new Set(chapters.map((c) => c.id));
  return chapters.map((c) => {
    if (c.id !== undefined) return c;
    let id = keyOf(c);
    while (used.has(id)) id = (id + 1) >>> 0;
    used.add(id);
    return { ...c, id };
  });
}

export function resolveChapter(
  chapters: Chapter[],
  number: number,
  key?: number,
) {
  if (key === undefined) return chapters[number - 1] ? number : 0;
  const current = chapters[number - 1];
  if (current && keyOf(current) === key) return number;
  const keys = chapters.map(keyOf);
  const index = keys.indexOf(key);
  return index >= 0 && index === keys.lastIndexOf(key) ? index + 1 : 0;
}

// Chapters within each group preserve their prior order. Ungrouped chapters follow the named volumes.
export function arrange(chapters: Chapter[], volumes: Volume[]) {
  const buckets = new Map(volumes.map((v) => [v.id, [] as Chapter[]]));
  const loose: Chapter[] = [];
  for (const c of chapters) {
    const bucket = c.volume ? buckets.get(c.volume) : undefined;
    if (bucket) bucket.push(c);
    else if (c.volume) {
      const detached = { ...c };
      delete detached.volume;
      loose.push(detached);
    } else loose.push(c);
  }
  return [...buckets.values(), loose].flat();
}
export function groups(chapters: Chapter[], volumes: Volume[]): Group[] {
  let start = 0;
  const result: Group[] = volumes.map((v) => {
    const offset = start;
    while (chapters[start]?.volume === v.id) start++;
    return { ...v, start: offset, count: start - offset };
  });
  if (start < chapters.length)
    result.push({
      title: "Chưa phân tập",
      start,
      count: chapters.length - start,
    });
  return result;
}
