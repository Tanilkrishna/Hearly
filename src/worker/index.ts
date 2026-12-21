import "dotenv/config";
import { checkDatabase } from "../infrastructure/database/readiness";
import { getDatabase } from "../infrastructure/database/client";
import { log } from "../infrastructure/logging/logger";
async function main() {
  try {
    await checkDatabase();
    log("info", "worker_foundation_ready", { process: "worker" });
    if (!process.argv.includes("--check")) {
      // Stage S1.5 adds durable job consumption. Until then run only a real readiness probe.
      log("warn", "job_processing_not_implemented", { process: "worker" });
      process.exitCode = 2;
    }
  } catch {
    log("error", "worker_readiness_failed", { process: "worker", code: "DATABASE_NOT_READY" });
    process.exitCode = 1;
  } finally {
    try { await getDatabase().$disconnect(); } catch { /* no client created if configuration invalid */ }
  }
}
void main();
