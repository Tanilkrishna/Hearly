import { getDatabase } from "./client";
export async function checkDatabase() {
  const marker = await getDatabase().systemMetadata.findUnique({ where: { key: "foundation_version" } });
  if (marker?.value !== "1") throw new Error("Foundation migration missing");
}
