import "dotenv/config";
import { spawnSync } from "node:child_process";
import { isolatedTestDatabase } from "../src/config/env";
const url = isolatedTestDatabase();
const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
  env: { ...process.env, DATABASE_URL: url }, stdio: "inherit",
});
process.exitCode = result.status ?? 1;
