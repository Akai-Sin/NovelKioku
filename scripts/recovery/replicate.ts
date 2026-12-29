import { Buffer } from "node:buffer";
import { budget } from "./daily.ts";
import { maximum } from "./cloud-seal.ts";
import { requireValid } from "./hosted-schema.ts";

export type CopyStore = {
  list(): Promise<{ key: string; size: number }[]>;
  create(key: string, body: Buffer): Promise<void>;
  read(key: string, size: number): Promise<Buffer>;
};
export async function replicate(
  day: string,
  r2: CopyStore,
  drive: CopyStore,
  generate: () => Promise<Buffer>,
  check: (bytes: Buffer) => boolean,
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
        check(bytes) &&
        (!archive || bytes.equals(archive)),
    );
    archive = bytes;
  }
  if (!archive) archive = await generate();
  requireValid(archive.length <= maximum && check(archive));
  for (const t of inventories) if (!t.found) budget(t.sizes, archive.length);
  for (const { store, key, found } of inventories) {
    if (found) continue;
    await store.create(key, archive);
    requireValid((await store.read(key, archive.length)).equals(archive));
  }
  return archive.length;
}
