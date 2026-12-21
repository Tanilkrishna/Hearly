type Level = "debug" | "info" | "warn" | "error";
const levels: Level[] = ["debug", "info", "warn", "error"];
type SafeFields = { requestId?: string; code?: string; process?: "web" | "worker" };
export function log(level: Level, event: string, fields: SafeFields = {}) {
  const configured = levels.includes(process.env.LOG_LEVEL as Level) ? process.env.LOG_LEVEL as Level : "info";
  if (levels.indexOf(level) < levels.indexOf(configured)) return;
  const entry = JSON.stringify({ time: new Date().toISOString(), level, event, requestId: fields.requestId, code: fields.code, process: fields.process });
  if (level === "error") console.error(entry);
  else if (level === "warn") console.warn(entry);
  else console.log(entry);
}
