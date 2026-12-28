import { conflicts } from "./split-chapters.ts";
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

export function reviewBatch(
  incoming: Chapter[],
  current: Chapter[],
  included: boolean[],
  confirmed: Map<number, number>,
) {
  const issues = conflicts(incoming, current, included);
  const additions: Chapter[] = [];
  const replacements = new Map<number, Chapter>();
  const pending: number[] = [];
  for (const [i, c] of incoming.entries()) {
    if (!included[i]) continue;
    const issue = issues.get(i);
    if (!issue) additions.push(c);
    else if (issue.target !== undefined && confirmed.get(i) === issue.target)
      replacements.set(issue.target, c);
    else pending.push(i);
  }
  function prepare(volumes: Volume[], volume: string, at: number) {
    if (pending.length || (!additions.length && !replacements.size))
      throw new Error("Unresolved import");
    const updated = current.map((c, i) => {
      const item = replacements.get(i);
      return item ? { ...c, title: item.title, text: item.text } : c;
    });
    return {
      chapters: insertChapters(updated, volumes, volume, at, additions),
      at: additions.length
        ? at
        : updated.findIndex((_, i) => replacements.has(i)),
    };
  }
  return {
    issues,
    pending,
    added: additions.length,
    replaced: replacements.size,
    prepare,
  };
}
