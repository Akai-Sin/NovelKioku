import { isRevisionId } from "../shared/revision-values.ts";
import { username } from "./credentials.ts";
import { record } from "./story.ts";

export type DeviceSession = {
  id: string;
  current: boolean;
  label: string;
  seen: number | null;
};
export type SessionRequest = { action: "devices"; name: string } & (
  | { op: "list" }
  | { op: "others"; current: string }
  | { op: "revoke"; current: string; target: string }
);
export function isSessionRequest(value: unknown): value is SessionRequest {
  if (
    !record(value) ||
    value.action !== "devices" ||
    typeof value.name !== "string" ||
    username(value.name) !== value.name
  )
    return false;
  const count = Object.keys(value).length;
  if (value.op === "list") return count === 3;
  if (!isRevisionId(value.current)) return false;
  return value.op === "others"
    ? count === 4
    : value.op === "revoke" &&
        count === 5 &&
        isRevisionId(value.target) &&
        value.current !== value.target;
}
export function deviceLabel(agent: string) {
  const browser = /Edg(e|A|iOS)?[/]/.test(agent)
    ? "Edge"
    : agent.includes("OPR/")
      ? "Opera"
      : agent.includes("SamsungBrowser/")
        ? "Samsung Internet"
        : /(Firefox|FxiOS)[/]/.test(agent)
          ? "Firefox"
          : /(Chrome|CriOS)[/]/.test(agent)
            ? "Chrome"
            : agent.includes("Safari/")
              ? "Safari"
              : "";
  const system = /Android/.test(agent)
    ? "Android"
    : /iPhone|iPad|iPod/.test(agent)
      ? "iOS"
      : /Windows/.test(agent)
        ? "Windows"
        : /CrOS/.test(agent)
          ? "ChromeOS"
          : /Mac OS/.test(agent)
            ? "macOS"
            : /Linux/.test(agent)
              ? "Linux"
              : "";
  return [browser, system].filter(Boolean).join(" · ") || "Không rõ";
}
const label =
  /^(Không rõ|(?:Edge|Opera|Samsung Internet|Firefox|Chrome|Safari)(?: · (?:Android|iOS|Windows|ChromeOS|macOS|Linux))?|Android|iOS|Windows|ChromeOS|macOS|Linux)$/;
export function isSessionList(rows: unknown): rows is DeviceSession[] {
  return (
    Array.isArray(rows) &&
    rows.every(
      (row: unknown) =>
        record(row) &&
        Object.keys(row).length === 4 &&
        isRevisionId(row.id) &&
        typeof row.current === "boolean" &&
        typeof row.label === "string" &&
        label.test(row.label) &&
        (row.seen === null ||
          (typeof row.seen === "number" &&
            Number.isSafeInteger(row.seen) &&
            row.seen > 0 &&
            row.seen < 8640000000000000)),
    ) &&
    rows.filter((row: DeviceSession) => row.current).length === 1 &&
    new Set(rows.map((row: DeviceSession) => row.id)).size === rows.length
  );
}
