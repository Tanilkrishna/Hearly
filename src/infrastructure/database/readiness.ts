import { getDatabase } from "./client";
export async function checkDatabase() {
  const markers=await getDatabase().systemMetadata.findMany({where:{key:{in:["foundation_version","auth_business_version"]}}});
  if(!["foundation_version","auth_business_version"].every(key=>markers.some(marker=>marker.key===key&&marker.value==="1")))throw new Error("Required migrations missing");
}
