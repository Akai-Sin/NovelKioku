import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { parseCatalogOrder } from "../src/modules/library/catalog-order.ts";

const novelId = randomUUID(), volumeId = randomUUID();
const initial = { operation: "ensureDefaultVolume", novelId, volumeId, entries: [] };
const entries = Array.from({ length:64 }, (_,i) => ({ id: randomUUID(), expected: i+1, position: 2147483647-i }));
const parts = { operation: "orderVolumes", novelId, entries };
const chapters = { operation: "orderChapters", novelId, volumeId, entries };
function reject(value: unknown) {
  assert.throws(() => parseCatalogOrder(value), /INVALID_CATALOG_ORDER/);
}

test("ordering snapshots bounded canonical entries without changing identity", () => {
  for (const value of [initial, parts, chapters]) {
    const parsed = parseCatalogOrder(value);
    assert.deepEqual(parsed,value);
    assert.notEqual(parsed.entries,value.entries);
    assert.ok(Buffer.byteLength(JSON.stringify(parsed))<8192);
    for (const key of ["title","owner","sql","destination","chapterId","sourceRef","body"])
      reject({ ...value, [key]: null });
    reject({ ...value, novelId:"00000000-0000-0000-0000-000000000000" });
    reject({ ...value, entries: undefined });
  }
});
test("reject ambiguous scopes, repeated IDs or slots, unordered and oversized requests", () => {
  const slot = { id:randomUUID(), expected:1, position:2 };
  for (const q of [{ ...initial, entries:[slot] },{ ...parts, volumeId },{ ...chapters, volumeId:null },
    { ...parts, operation:"move" },{ ...parts, operation:"ensureDefaultVolume", entries:[] }]) reject(q);
  for (const bad of [[], [...entries,slot], [slot,slot], [slot,{ ...slot, expected:2, position:1 }],
    [slot,{ ...slot, id:randomUUID(), expected:2 }], [slot,{ ...slot, id:randomUUID(), position:3 }],
    [...entries].reverse(), [{ ...slot, id:"bad" }], [{ ...slot, extra:1 }], new Array(1),
    Object.assign([slot], { x:1 }), Object.defineProperty([slot],"0",{get(){throw new Error("getter");}})])
    reject({ ...chapters, entries:bad });
  for (const n of [0,-1,2147483648,1.1,"1",NaN,null]) {
    reject({ ...parts, entries:[{ ...slot, expected:n }] });
    reject({ ...chapters, entries:[{ ...slot, position:n }] });
  }
});
