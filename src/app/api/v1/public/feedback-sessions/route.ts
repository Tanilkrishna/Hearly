import {parseBody,respond} from "@/modules/business/http";
import {checkPublicOrigin} from "@/modules/feedback/http";
import {sessionSchema} from "@/modules/feedback/contracts";
import {startSession} from "@/modules/feedback/service";
import {throttle,consume,quotaKey,quotaPolicies} from "@/modules/security/quota";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>{checkPublicOrigin(request);await throttle("publicSession");const input=await parseBody(request,sessionSchema);await consume(quotaKey("publicSession",input.publicToken),quotaPolicies.publicSession.subject,quotaPolicies.publicSession.seconds);return startSession(input);},201);}
