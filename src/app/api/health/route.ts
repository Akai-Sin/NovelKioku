import { healthStatus } from "@/lib/project";

export function GET() {
  return Response.json(healthStatus(), { headers: { "Cache-Control": "no-store" } });
}
