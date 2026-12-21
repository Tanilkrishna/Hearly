import { describe, expect, it } from "vitest";
import { isolatedTestDatabase, readRuntimeEnv } from "@/config/env";
describe("runtime configuration", () => {
  it("requires a PostgreSQL connection", () => expect(() => readRuntimeEnv({})).toThrow("DATABASE_URL"));
  it("rejects non-postgres URLs", () => expect(() => readRuntimeEnv({ DATABASE_URL: "https://example.com" })).toThrow());
  it("defaults log level", () => expect(readRuntimeEnv({ DATABASE_URL: "postgresql://user:pass@localhost/dev" }).LOG_LEVEL).toBe("info"));
  it("never includes credential values in validation error", () => expect(() => readRuntimeEnv({ DATABASE_URL: "my-secret-password" })).not.toThrow("my-secret-password"));
  it("requires an isolated test database", () => expect(() => isolatedTestDatabase({TEST_DATABASE_URL: "postgresql://x:y@localhost/hearly_dev"})).toThrow());
  it("rejects matching application database names", () => expect(() => isolatedTestDatabase({DATABASE_URL:"postgresql://a:b@localhost/hearly_test",TEST_DATABASE_URL:"postgresql://x:y@localhost/hearly_test"})).toThrow());
  it("accepts a separate test target", () => expect(isolatedTestDatabase({DATABASE_URL:"postgresql://a:b@localhost/hearly_dev",TEST_DATABASE_URL:"postgresql://x:y@localhost/hearly_test"})).toContain("hearly_test"));
});
