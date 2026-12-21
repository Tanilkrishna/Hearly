import {z} from "zod";
import {authorize,parseBody,respond,RequestError} from "@/modules/business/http";
import {linkDisableSchema} from "@/modules/feedback/contracts";
import {disableLink} from "@/modules/feedback/service";
export const dynamic="force-dynamic";
export function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){return respond(async()=>{const owner=await authorize(request,true);await parseBody(request,linkDisableSchema);const {id}=await params;if(!z.uuid().safeParse(id).success)throw new RequestError(404,"NOT_FOUND");return disableLink(owner,id);});}
