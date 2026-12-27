"use client";
import { useState } from "react";
import type { Group } from "@/lib/volumes";
import { searchKey } from "./books";

function normalize(value: string) {
  return searchKey(value).replace(/\s+/g, " ");
}

export function useChapterSearch(titles: string[], sections: Group[]) {
  const [query, setQuery] = useState("");
  const [volume, setVolume] = useState("");
  const term = normalize(query);
  const number = /^(?:chuong\s*)?(\d+)$/.exec(term)?.[1];
  const selected = sections.find((g) => (g.id ?? "loose") === volume);
  const matches: { number: number; title: string; group?: Group }[] = [];
  const labels = new Map<number, string>();
  let index = 0;
  for (const [i, title] of titles.entries()) {
    let group = sections[index];
    while (group && i >= group.start + group.count) group = sections[++index];
    if (selected && group !== selected) continue;
    if (
      term &&
      (number !== undefined
        ? Number(number) !== i + 1
        : !normalize(title).includes(term))
    )
      continue;
    if (group && matches.at(-1)?.group !== group)
      labels.set(i + 1, group.title);
    matches.push({ title, number: i + 1, ...(group ? { group } : {}) });
  }
  const controls = (
    <div className="chapter-search">
      <input
        type="search"
        aria-label="Tìm theo số hoặc tên chương"
        placeholder="Tìm theo số hoặc tên chương"
        value={query}
        autoComplete="off"
        onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      {sections.length > 0 && (
        <select
          aria-label="Lọc theo tập"
          value={selected ? volume : ""}
          onChange={(e) => setVolume(e.currentTarget.value)}
        >
          <option value="">Tất cả các tập</option>
          {sections.map((g) => (
            <option key={g.id ?? "loose"} value={g.id ?? "loose"}>
              {g.title}
            </option>
          ))}
        </select>
      )}
      {matches.length === 0 && <div role="status">Không tìm thấy chương.</div>}
    </div>
  );
  return { controls, matches, labels, term, volume: selected ? volume : "" };
}
