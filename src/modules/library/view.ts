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


// Browser projections contain session handles and DOM offsets only.
export type TitleResults = {state:"invalid"|"unavailable"|"error"} | {
  state:"ready"; items:readonly {title:string;open:string|null}[]; next:string|null;
};
export type TitleAction=(kind:string,term:string,local:boolean,after:string|null)=>Promise<TitleResults>;
export type FindAction=(revision:string,term:string)=>Promise<
  {state:"invalid"|"unsupported"|"limit"|"stale"} |
  {state:"ready";revision:string;spans:readonly {start:number;end:number}[];truncated:boolean}
>;
export type ShelfTools={titles?:TitleAction|undefined;find?:FindAction|undefined};
