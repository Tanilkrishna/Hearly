import {respond} from "@/modules/business/http";
import {readPrivacyRequest} from "@/modules/privacy/http";
import {requestPrivacy} from "@/modules/privacy/service";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>requestPrivacy(await readPrivacyRequest(request)));}
