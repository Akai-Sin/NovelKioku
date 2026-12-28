import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deviceLabel,
  isSessionList,
  isSessionRequest,
} from "../src/lib/session-devices.ts";
const id = "165efb93-2581-40c5-b61d-8b7733267a5e";
const here = { id, label: "Chrome · Android", seen: 123456, current: true };
test("device labels exclude raw user agents and private identifiers", () => {
  assert.equal(deviceLabel("Android Pixel 9 Chrome/123 private"), here.label);
  assert.equal(
    deviceLabel("Windows NT 10 Chrome/111 Edg/111"),
    "Edge · Windows",
  );
  assert.equal(deviceLabel("iPhone Mac OS X Safari/14"), "Safari · iOS");
  assert.equal(deviceLabel("private"), "Không rõ");
});
test("session lists require one current session, safe metadata and unique identifiers", () => {
  assert.ok(isSessionList([here]));
  for (const value of [
    null,
    [],
    [here, here],
    [{ ...here, current: false }],
    [{ ...here, id: "token" }],
    [{ ...here, seen: -1 }],
    [{ ...here, label: "private" }],
    [{ ...here, digest: "x" }],
  ])
    assert.ok(!isSessionList(value));
});
test("session mutations require explicit operations and a distinct target", () => {
  const base = { action: "devices", name: "sample", op: "list" };
  assert.ok(isSessionRequest(base));
  assert.ok(isSessionRequest({ ...base, op: "others", current: id }));
  assert.ok(
    isSessionRequest({
      ...base,
      op: "revoke",
      current: id,
      target: "165efb93-2581-40c5-b61d-8b7733267a5f",
    }),
  );
  for (const value of [
    { ...base, target: id },
    { ...base, op: "others" },
    { ...base, op: "revoke", current: id, target: id },
    { ...base, op: "revoke", current: id, target: "all" },
    { ...base, name: "" },
  ])
    assert.ok(!isSessionRequest(value));
});
