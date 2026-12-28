import { groups, type Chapter, type Volume } from "./volumes.ts";

export function insertionRange(
  current: Chapter[],
  volumes: Volume[],
  volume: string,
) {
  const group = groups(current, volumes).find((g) => (g.id ?? "") === volume);
  if (group) return { start: group.start, count: group.count };
  if (volume) throw new Error("Unknown volume");
  return { start: current.length, count: 0 };
}

export function insertChapters(
  current: Chapter[],
  volumes: Volume[],
  volume: string,
  at: number,
  selected: Chapter[],
) {
  const { start, count } = insertionRange(current, volumes, volume);
  if (!Number.isInteger(at) || at < start || at > start + count)
    throw new Error("Invalid insertion point");
  const added = selected.map(({ title, text }) =>
    volume ? { title, text, volume } : { title, text },
  );
  return [...current.slice(0, at), ...added, ...current.slice(at)];
}
