import { books } from "./books";

export function collectionPath(name: string) {
  // Keep dot segments from being resolved as directories by the browser.
  const segment =
    name === "." || name === ".." || name.startsWith("~") ? "~" + name : name;
  return "/collection/" + encodeURIComponent(segment);
}

// Only views whose full public input already ships with this document.
export function localRoute(path: string) {
  if (
    path === "/" ||
    path === "/catalog" ||
    path === "/login" ||
    path === "/account" ||
    path === "/setting" ||
    path === "/favorite" ||
    path === "/collection" ||
    path === "/history" ||
    path === "/library"
  )
    return { path } as const;
  const segment = /^\/collection\/([^/]+)$/.exec(path)?.[1];
  if (segment) {
    try {
      const name = decodeURIComponent(segment).replace(/^~/, "");
      if (name.trim() && name.length <= 80)
        return { path: "/collection", name } as const;
    } catch {
      return;
    }
    return;
  }
  const match = /^\/novel\/([0-9]+)(?:\/chapter\/([12]))?$/.exec(path);
  if (!match) return;
  const book = books.find((item) => item.id === match[1]);
  if (!book) return;
  return { book, chapter: match[2] } as const;
}
