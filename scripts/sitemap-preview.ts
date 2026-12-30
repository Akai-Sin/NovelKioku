import { storyId, type Listing } from "../src/lib/story.ts";

// Pre-release only. Operate on the public projection, never enumerate accounts,
// editions, private shelves or chapter text to prepare discovery URLs.
export function sitemapPreview(rows: readonly Listing[]) {
  const paths = new Set(["/", "/catalog", "/privacy"]);
  for (const row of rows) {
    if (row.visible !== true || row.erasing || !storyId(row.id)) continue;
    paths.add("/novel/" + row.id);
  }
  return Array.from(paths, (path) => "https://novelkioku.com" + path);
}
