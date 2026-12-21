import "dotenv/config";
import { defineConfig } from "prisma/config";
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Generation and validation do not require a live database; migrate requires a real URL.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
