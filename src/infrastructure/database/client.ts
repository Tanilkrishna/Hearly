import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { readRuntimeEnv } from "@/config/env";
export function createDatabase(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, options: "-c timezone=UTC", connectionTimeoutMillis: 3000, max: 5 }) });
}
const globalDb = globalThis as typeof globalThis & { hearlyDb?: ReturnType<typeof createDatabase> };
export function getDatabase() {
  return globalDb.hearlyDb ??= createDatabase(readRuntimeEnv().DATABASE_URL);
}
