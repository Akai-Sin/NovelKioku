// Public reader only. Persist numeric anchors, never story text or account data.
export const positionPrefix = "nk:reading:1:";

export function chapterKey(title: string, text: string) {
  // A compact change detector for edits and reordering, not an integrity check.
  let hash = 2166136261;
  for (const value of [title, text]) {
    for (let i = 0; i < value.length; i++) {
      hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
    }
    hash = Math.imul(hash ^ value.length, 16777619);
  }
  return hash >>> 0;
}

export type Mark = {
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

export function loadMark(root: string): Mark | null {
  try {
    const m = JSON.parse(localStorage.getItem(positionPrefix + root) ?? "null");
    if (
      !m ||
      ![
        m.chapter,
        m.key,
        m.y,
        m.width,
        m.height,
        m.start,
        m.paragraph,
        m.offset,
        m.top,
      ].every(Number.isSafeInteger) ||
      m.chapter < 1 ||
      m.key < 0 ||
      m.y < 0 ||
      m.paragraph < -1 ||
      m.offset < 0
    )
      return null;
    return m;
  } catch {
    return null;
  }
}

export function storeMark(root: string, mark: Mark | null) {
  try {
    if (mark) localStorage.setItem(positionPrefix + root, JSON.stringify(mark));
    else localStorage.removeItem(positionPrefix + root);
  } catch {
    // Storage may be disabled or full. Reading must still work.
  }
}

function line(node: Text, offset: number) {
  const range = document.createRange();
  range.setStart(node, offset);
  range.setEnd(node, offset + 1);
  return range.getBoundingClientRect();
}

export function capture(body: HTMLElement, chapter: number, key: number): Mark {
  const y = Math.max(0, Math.round(window.scrollY));
  const mark = {
    chapter,
    key,
    y,
    width: body.offsetWidth,
    height: body.offsetHeight,
    start: Math.round(body.getBoundingClientRect().top + window.scrollY),
    paragraph: -1,
    offset: 0,
    top: 0,
  };
  if (!y || body.getBoundingClientRect().top > 0) return mark;
  for (let i = 0; i < body.children.length; i++) {
    const p = body.children[i];
    if (!p || p.getBoundingClientRect().bottom <= 0) continue;
    const node = p.firstChild;
    if (!(node instanceof Text) || !node.length) continue;
    // Locate the first visible line even for a chapter in one large text node.
    let left = 0;
    let right = node.length - 1;
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (line(node, mid).bottom <= 0) left = mid + 1;
      else right = mid;
    }
    const rect = line(node, left);
    if (rect.bottom > 0)
      return { ...mark, paragraph: i, offset: left, top: Math.round(rect.top) };
  }
  return mark;
}

export function restore(body: HTMLElement, mark: Mark | null) {
  let top = mark?.y ?? 0;
  if (mark && mark.paragraph >= 0) {
    const node = body.children[mark.paragraph]?.firstChild;
    if (node instanceof Text && mark.offset < node.length)
      top = window.scrollY + line(node, mark.offset).top - mark.top;
  }
  window.scrollTo({ top, behavior: "instant" });
}
