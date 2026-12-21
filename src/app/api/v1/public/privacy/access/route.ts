import {respond} from "@/modules/business/http";
import {readPrivacyAccess} from "@/modules/privacy/http";
import {accessFeedback} from "@/modules/privacy/service";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>accessFeedback(await readPrivacyAccess(request)));}
