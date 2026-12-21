import { describe, expect, it, vi } from "vitest";
vi.mock("@/infrastructure/database/readiness", () => ({checkDatabase: vi.fn()}));
import { checkDatabase } from "@/infrastructure/database/readiness";
import { GET as live } from "@/app/api/health/live/route";
import { GET as ready } from "@/app/api/health/ready/route";
describe("health endpoints", () => {
  it("liveness does not query database", async () => {
    expect(await live().json()).toEqual({status:"live"});
    expect(checkDatabase).not.toHaveBeenCalled();
  });
  it("readiness reports a verified migration", async () => {
    vi.mocked(checkDatabase).mockResolvedValueOnce(undefined);
    expect((await ready()).status).toBe(200);
  });
  it("readiness fails closed without exposing connection details", async () => {
    vi.mocked(checkDatabase).mockRejectedValueOnce(new Error("postgres://secret"));
    const response = await ready();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("postgres://");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
