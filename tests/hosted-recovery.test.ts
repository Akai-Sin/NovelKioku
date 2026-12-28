import test from "node:test";
import { execFileSync } from "node:child_process";

test("Hosted recovery authenticates independent application and edition data offline", () => {
  execFileSync(process.execPath, [
    "--conditions=react-server",
    "scripts/recovery/hosted-check.ts",
  ]);
});
