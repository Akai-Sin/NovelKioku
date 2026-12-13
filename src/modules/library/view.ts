/** UI-only data. Navigation handles are scoped to one server-side reader session. */
export type Shelf = "novels" | "volumes" | "chapters";
export type Listing = {
  kind: Shelf;
  items: readonly { title: string; position: number | null; open: string | null }[];
  next: string | null;
};
export type LoadListing = (handle: string | null) => Promise<Listing | null>;

export type ChapterView =
  | {state:"unavailable"|"unpublished"}
  | {state:"published"; text:string; revision:string};
export type ReadChapter = (handle:string)=>Promise<ChapterView>;
