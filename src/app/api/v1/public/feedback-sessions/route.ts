import {parseBody,respond} from "@/modules/business/http";
import {checkPublicOrigin} from "@/modules/feedback/http";
import {sessionSchema} from "@/modules/feedback/contracts";
import {startSession} from "@/modules/feedback/service";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>{checkPublicOrigin(request);return startSession(await parseBody(request,sessionSchema));},201);}
