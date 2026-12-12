import { isPosition } from "../../shared/catalog-values.ts";
import { record } from "./catalog-contracts.ts";
import { isCatalogId } from "./catalog-writes.ts";

export type Slot = { readonly id: string; readonly expected: number; readonly position: number };
export type CatalogOrder =
  | { operation: "ensureDefaultVolume"; novelId: string; volumeId: string; entries: readonly [] }
  | { operation: "orderVolumes"; novelId: string; entries: readonly Slot[] }
  | { operation: "orderChapters"; novelId: string; volumeId: string; entries: readonly Slot[] };

function invalid(): never { throw new Error("INVALID_CATALOG_ORDER"); }

export function parseCatalogOrder(value: unknown): CatalogOrder {
  const q = record(value, ["operation","novelId","entries"], ["volumeId"], invalid);
  const { operation, novelId, volumeId, entries } = q;
  if (!isCatalogId(novelId) || !Array.isArray(entries) || entries.length > 64 ||
      Object.getPrototypeOf(entries) !== Array.prototype || Reflect.ownKeys(entries).length !== entries.length+1)
    return invalid();
  if (operation === "ensureDefaultVolume") {
    if (!isCatalogId(volumeId) || entries.length !== 0) return invalid();
    return { operation, novelId, volumeId, entries: [] };
  }
  if (!entries.length || (operation !== "orderVolumes" && operation !== "orderChapters")) return invalid();
  const ids = new Set<string>(), slots = new Set<number>();
  const rows: Slot[] = [];
  let previous = 0;
  for (let i=0; i<entries.length; i++) {
    const d = Object.getOwnPropertyDescriptor(entries,String(i));
    if (!d?.enumerable || !("value" in d)) return invalid();
    const { id, expected, position } = record(d.value, ["id","expected","position"], [], invalid);
    if (!isCatalogId(id) || ids.has(id) || !isPosition(expected) || expected<=previous ||
        !isPosition(position) || slots.has(position)) return invalid();
    ids.add(id);
    slots.add(position);
    previous = expected;
    rows.push({ id, expected, position });
  }
  if (operation === "orderVolumes" && !Object.hasOwn(q,"volumeId")) return { operation, novelId, entries: rows };
  if (operation === "orderChapters" && isCatalogId(volumeId)) return { operation, novelId, volumeId, entries: rows };
  return invalid();
}
