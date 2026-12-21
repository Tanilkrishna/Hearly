import {parseBody,respond} from "@/modules/business/http";
import {checkPublicOrigin} from "@/modules/feedback/http";
import {submitSchema} from "@/modules/feedback/contracts";
import {submitFeedback} from "@/modules/feedback/service";
import {throttle,consume,quotaKey,quotaPolicies} from "@/modules/security/quota";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>{checkPublicOrigin(request);await throttle("publicSubmit");const input=await parseBody(request,submitSchema);await consume(quotaKey("publicSubmit",input.sessionId),quotaPolicies.publicSubmit.subject,quotaPolicies.publicSubmit.seconds);return submitFeedback(input);},201);}
