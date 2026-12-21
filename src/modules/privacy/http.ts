import {checkPublicOrigin} from "@/modules/feedback/http";
import {parseBody} from "@/modules/business/http";
import {throttle,consume,quotaKey,quotaPolicies} from "@/modules/security/quota";
import {accessSchema,privacyRequestSchema} from "./contracts";
export async function readPrivacyAccess(request:Request){
  checkPublicOrigin(request);await throttle("privacy");
  const input=await parseBody(request,accessSchema);
  await consume(quotaKey("privacy",input.receiptId),quotaPolicies.privacy.subject,quotaPolicies.privacy.seconds);
  return input;
}
export async function readPrivacyRequest(request:Request){
  checkPublicOrigin(request);await throttle("privacy");
  const input=await parseBody(request,privacyRequestSchema);
  await consume(quotaKey("privacy",input.receiptId),quotaPolicies.privacy.subject,quotaPolicies.privacy.seconds);
  return input;
}
