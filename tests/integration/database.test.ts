import "dotenv/config";
import { afterAll, beforeAll, expect, it } from "vitest";
import { isolatedTestDatabase } from "@/config/env";
import { createDatabase } from "@/infrastructure/database/client";
let db: ReturnType<typeof createDatabase>;
beforeAll(() => { db = createDatabase(isolatedTestDatabase()); });
afterAll(async () => { await db?.$disconnect(); });
it("connects to isolated PostgreSQL and verifies the applied migration", async () => {
  expect(await db.systemMetadata.findUnique({where:{key:"foundation_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"auth_business_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"feedback_collection_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"voice_feedback_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"ai_pipeline_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"owner_workspace_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"hardening_version"}})).toMatchObject({value:"1"});
  expect(await db.systemMetadata.findUnique({where:{key:"hardening_notice_version"}})).toMatchObject({value:"1"});
});
