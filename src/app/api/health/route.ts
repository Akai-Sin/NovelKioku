import { healthStatus } from "@/lib/project.mjs";

export function GET() {
  return Response.json(healthStatus(), { headers: { "Cache-Control": "no-store" } });
}
