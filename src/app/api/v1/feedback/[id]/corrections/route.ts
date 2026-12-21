export const dynamic="force-dynamic";
import {authorize,respond,parseBody} from "@/modules/business/http";
import {resource} from "@/modules/owner/http";
import {correctFeedback} from "@/modules/owner/service";
import {correctionSchema} from "@/modules/owner/contracts";
export function POST(request:Request,{params}:{params:Promise<{id:string}>}){return respond(async()=>correctFeedback(await authorize(request,true),await resource(params),await parseBody(request,correctionSchema,40000)));}
