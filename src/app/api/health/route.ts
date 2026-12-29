import { probeRuntime } from "@/infrastructure/runtime-inventory";
import { healthStatus } from "@/lib/project";

export function GET(request: Request) {
  probeRuntime("api", request.headers);
  return Response.json(healthStatus(), { headers: { "Cache-Control": "no-store" } });
}
