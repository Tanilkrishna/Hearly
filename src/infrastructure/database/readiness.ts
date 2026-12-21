import {assertJournalReconciled} from "@/modules/privacy/journal";
import { getDatabase } from "./client";
export async function checkDatabase() {
  const markers=await getDatabase().systemMetadata.findMany({where:{key:{in:["foundation_version","auth_business_version","feedback_collection_version","voice_feedback_version","ai_pipeline_version","owner_workspace_version","hardening_version","hardening_notice_version"]}}});
  if(!["foundation_version","auth_business_version","feedback_collection_version","voice_feedback_version","ai_pipeline_version","owner_workspace_version","hardening_version","hardening_notice_version"].every(key=>markers.some(marker=>marker.key===key&&marker.value==="1")))throw new Error("Required migrations missing");
  await assertJournalReconciled(getDatabase());
}
