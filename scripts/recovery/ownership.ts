import { requireValid } from "./hosted-schema.ts";

export type Ownership = ReturnType<typeof registry>;
export function registry(
  rows: readonly { object_name: string; stamp: string }[],
  insert: (key: string, stamp: string) => Promise<void>,
) {
  const stamps = new Map(rows.map((row) => [row.object_name, row.stamp]));
  return {
    known: (key: string) => stamps.has(key),
    matches: (key: string, stamp: string) => stamps.get(key) === stamp,
    async enroll(key: string, stamp: string) {
      requireValid(
        !stamps.has(key) &&
          /^daily[/-]\d{4}-\d{2}-\d{2}\.nkb$/.test(key) &&
          stamp.length >= 8 &&
          stamp.length <= 300,
      );
      await insert(key, stamp);
      stamps.set(key, stamp);
    },
  };
}
