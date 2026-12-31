import { rowsPerRelation, metadataBytes } from "./limits.ts";
import { Buffer } from "node:buffer";
import { columns } from "./hosted-sql.ts";

type Row = Record<string, unknown>;
export function requireValid(ok: unknown): asserts ok {
  if (!ok) throw Error("Invalid recovery input");
}
export function record(value: unknown): asserts value is Row {
  requireValid(value && typeof value === "object" && !Array.isArray(value));
}
export function metadata(snapshot: unknown) {
  requireValid(
    typeof snapshot === "string" && Buffer.byteLength(snapshot) <= metadataBytes,
  );
  const parsed: unknown = JSON.parse(snapshot);
  record(parsed);
  requireValid(Object.keys(parsed).length === Object.keys(columns).length);
  const rows: Record<string, Row[]> = {};
  for (const [name, fields] of Object.entries(columns)) {
    const list = parsed[name];
    requireValid(Array.isArray(list) && list.length <= rowsPerRelation);
    const names = fields.split(",");
    for (const item of list) {
      record(item);
      requireValid(
        Object.keys(item).length === names.length &&
          names.every((k) => Object.hasOwn(item, k)),
      );
    }
    rows[name] = list;
  }
  return rows as Record<keyof typeof columns, Row[]>;
}
