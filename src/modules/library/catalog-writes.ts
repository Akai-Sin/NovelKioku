import { isMetadataText, isPosition, isSourceRef, isUuid } from "../../shared/catalog-values.ts";
import { record } from "./catalog-contracts.ts";

type Book = { novelId: string };
type Part = Book & { volumeId: string };
type Chapter = Part & { chapterId: string };
type Title = { title: string };
type Metadata = Title & { sourceRef: string | null };
type Create<T> = T & { position: number };
type Edit<T> = T & { expected: T };

export type CatalogWrite =
  | ({ operation: "createNovel" } & Book & Metadata)
  | ({ operation: "createVolume" } & Part & Create<Title>)
  | ({ operation: "createChapter" } & Chapter & Create<Metadata>)
  | ({ operation: "editNovel" } & Book & Edit<Metadata>)
  | ({ operation: "editVolume" } & Part & Edit<Title>)
  | ({ operation: "editChapter" } & Chapter & Edit<Metadata>);

function invalid(): never { throw new Error("INVALID_CATALOG_WRITE"); }

// The existing independent archive accepts canonical v4 entity IDs only.
export function isCatalogId(value: unknown): value is string {
  return isUuid(value) && value[14] === "4" && /[89ab]/.test(value.charAt(19));
}
function id(value: unknown) {
  if (!isCatalogId(value)) return invalid();
  return value;
}
function title(value: unknown) {
  return isMetadataText(value,512) ? value : invalid();
}
function metadata(row: Record<string,unknown>) {
  if (!isSourceRef(row.sourceRef)) return invalid();
  return { title: title(row.title), sourceRef: row.sourceRef };
}
function expected(value: unknown) {
  return metadata(record(value, ["title","sourceRef"], [], invalid));
}

export function parseCatalogWrite(value: unknown): CatalogWrite {
  const row = record(value, ["operation","novelId","title"],
    ["volumeId","chapterId","sourceRef","position","expected"], invalid);
  const operation = row.operation;
  const novelId = id(row.novelId);
  // Each branch consumes exactly its required properties. No implicit nulls.
  const count = (n: number) => { if (Object.keys(row).length !== n) invalid(); };
  const slot = () => isPosition(row.position) ? row.position : invalid();
  switch (operation) {
    case "createNovel":
      count(4);
      return { operation, novelId, ...metadata(row) };
    case "editNovel":
      count(5);
      return { operation, novelId, ...metadata(row), expected: expected(row.expected) };
    case "createVolume":
      count(5);
      return { operation, novelId, volumeId: id(row.volumeId), position: slot(), title: title(row.title) };
    case "editVolume": {
      count(5);
      const prior = record(row.expected, ["title"], [], invalid);
      return { operation, novelId, volumeId: id(row.volumeId), title: title(row.title),
        expected: { title: title(prior.title) } };
    }
    case "createChapter":
      count(7);
      return { operation, novelId, volumeId: id(row.volumeId), chapterId: id(row.chapterId),
        position: slot(), ...metadata(row) };
    case "editChapter":
      count(7);
      return { operation, novelId, volumeId: id(row.volumeId), chapterId: id(row.chapterId),
        expected: expected(row.expected), ...metadata(row) };
    default: return invalid();
  }
}
