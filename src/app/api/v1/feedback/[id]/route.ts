export const dynamic="force-dynamic";
import {authorize,respond} from "@/modules/business/http";
import {query,resource} from "@/modules/owner/http";
import {getFeedback} from "@/modules/owner/service";
export function GET(request:Request,{params}:{params:Promise<{id:string}>}){return respond(async()=>getFeedback(await authorize(request),query(request).businessId,await resource(params)));}
