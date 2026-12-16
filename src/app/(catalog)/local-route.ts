import { books } from "./books";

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
  const match = /^\/novel\/([0-9]+)(?:\/chapter\/([12]))?$/.exec(path);
  if (!match) return;
  const book = books.find((item) => item.id === match[1]);
  if (!book) return;
  return { book, chapter: match[2] } as const;
}
