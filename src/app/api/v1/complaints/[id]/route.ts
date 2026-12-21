export const dynamic="force-dynamic";
import {authorize,respond,parseBody} from "@/modules/business/http";
import {resource} from "@/modules/owner/http";
import {changeComplaint} from "@/modules/owner/service";
import {complaintSchema} from "@/modules/owner/contracts";
export function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){return respond(async()=>changeComplaint(await authorize(request,true),await resource(params),await parseBody(request,complaintSchema)));}
