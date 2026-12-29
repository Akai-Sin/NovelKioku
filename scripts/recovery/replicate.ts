import { Buffer } from "node:buffer";
import { budget } from "./daily.ts";
import { maximum } from "./cloud-seal.ts";
import { requireValid } from "./hosted-schema.ts";

export type CopyStore = {
  remove(key: string): Promise<void>;
  list(): Promise<{ key: string; size: number }[]>;
  create(key: string, body: Buffer): Promise<void>;
  read(key: string, size: number): Promise<Buffer>;
};
export async function replicate(
  day: string,
  r2: CopyStore,
  drive: CopyStore,
  generate: () => Promise<Buffer>,
  check: (bytes: Buffer, date: string) => boolean,
) {
  const name = day + ".nkb";
  const targets = [
    { store: r2, key: "daily/" + name },
    { store: drive, key: "daily-" + name },
  ];
  const inventories = await Promise.all(
    targets.map(async (t) => {
      const all = await t.store.list();
      const sizes = all.map((i) => i.size);
      budget(sizes, 0);
      const found = all.filter((o) => o.key === t.key);
      requireValid(found.length <= 1);
      return { ...t, sizes, found: found[0] };
    }),
  );
  let archive: Buffer | undefined;
  for (const { store, key, found } of inventories) {
    if (!found) continue;
    requireValid(found.size > 0 && found.size <= maximum);
    const bytes = await store.read(key, found.size);
    requireValid(
      bytes.length === found.size &&
        check(bytes, day) &&
        (!archive || bytes.equals(archive)),
    );
    archive = bytes;
  }
  if (!archive) archive = await generate();
  requireValid(archive.length <= maximum && check(archive, day));
  for (const t of inventories) if (!t.found) budget(t.sizes, archive.length);
  for (const { store, key, found } of inventories) {
    if (found) continue;
    await store.create(key, archive);
    requireValid((await store.read(key, archive.length)).equals(archive));
  }
  await rotate(day, [r2, drive], check);
  return archive.length;
}

// Check both inventories again after the write. A partial delete can leave
// one orphan, so rank the union and require five complete pairs first.
async function rotate(
  day: string,
  stores: CopyStore[],
  check: (b: Buffer, date: string) => boolean,
) {
  const dates = new Set<string>([day]);
  const copies = await Promise.all(
    stores.map(async (store, index) => {
      const prefix = index === 0 ? "daily/" : "daily-";
      const byDay = new Map<string, { key: string; size: number }>();
      for (const item of await store.list()) {
        if (!item.key.startsWith(prefix)) continue;
        const date = /^(\d{4}-\d{2}-\d{2})\.nkb$/.exec(
          item.key.slice(prefix.length),
        )?.[1];
        if (
          !date ||
          date > day ||
          !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date
        )
          continue;
        requireValid(!byDay.has(date));
        dates.add(date);
        byDay.set(date, item);
      }
      return { store, byDay };
    }),
  );
  const ordered = [...dates].sort().reverse();
  requireValid(copies.every(({ byDay }) => byDay.has(day)));
  if (ordered.length <= 5) return;

  async function verify(date: string, pair: boolean) {
    let first: Buffer | undefined;
    for (const { store, byDay } of copies) {
      const item = byDay.get(date);
      if (!item) {
        requireValid(!pair);
        continue;
      }
      requireValid(
        Number.isSafeInteger(item.size) &&
          item.size > 0 &&
          item.size <= maximum,
      );
      const bytes = await store.read(item.key, item.size);
      requireValid(
        bytes.length === item.size &&
          check(bytes, date) &&
          (!first || first.equals(bytes)),
      );
      first = bytes;
    }
  }
  for (const date of ordered.slice(0, 5)) await verify(date, true);
  for (const date of ordered.slice(5).reverse()) {
    await verify(date, false);
    for (const { store, byDay } of copies) {
      const item = byDay.get(date);
      if (item) await store.remove(item.key);
    }
  }
}
