import { z } from "zod";
const postgresUrl = z.string().url().refine((value) => /^postgres(ql)?:\/\//.test(value), "Expected a PostgreSQL URL");
const runtimeSchema = z.object({
  DATABASE_URL: postgresUrl,
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});
export function readRuntimeEnv(source: Record<string, string | undefined> = process.env) {
  const parsed = runtimeSchema.safeParse(source);
  if (!parsed.success) throw new Error("Invalid server configuration: " + parsed.error.issues.map((issue) => issue.path.join(".")).join(", "));
  return parsed.data;
}
export function isolatedTestDatabase(source: Record<string, string | undefined> = process.env): string {
  const test = postgresUrl.parse(source.TEST_DATABASE_URL);
  const url = new URL(test);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!/^hearly_test(?:_[a-z0-9_]+)?$/.test(database)) throw new Error("Refusing integration test: database must be named hearly_test or hearly_test_<suffix>");
  if (source.DATABASE_URL) {
    const dev = new URL(postgresUrl.parse(source.DATABASE_URL));
    if (decodeURIComponent(dev.pathname.slice(1)) === database) throw new Error("Refusing integration test: test and app share a database name");
  }
  return test;
}
