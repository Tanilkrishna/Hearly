import { randomUUID } from "node:crypto";
import { checkDatabase } from "@/infrastructure/database/readiness";
import { log } from "@/infrastructure/logging/logger";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET() {
  const requestId = randomUUID();
  const headers = { "Cache-Control": "no-store", "X-Request-Id": requestId };
  try {
    await checkDatabase();
    return Response.json({ status: "ready" }, { headers });
  } catch {
    log("warn", "readiness_failed", { requestId, code: "DATABASE_NOT_READY", process: "web" });
    return Response.json({ status: "not_ready", requestId }, { status: 503, headers });
  }
}
