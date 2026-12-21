import {parseBody,respond} from "@/modules/business/http";
import {checkPublicOrigin} from "@/modules/feedback/http";
import {submitSchema} from "@/modules/feedback/contracts";
import {submitFeedback} from "@/modules/feedback/service";
export const dynamic="force-dynamic";
export function POST(request:Request){return respond(async()=>{checkPublicOrigin(request);return submitFeedback(await parseBody(request,submitSchema));},201);}
