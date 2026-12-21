import { z } from "zod";
import { authorize, parseBody, respond, RequestError } from "@/modules/business/http";
import { updateBusinessSchema } from "@/modules/business/contracts";
import { getBusiness, updateBusiness } from "@/modules/business/service";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
async function idOf(context:Context){const result=z.uuid().safeParse((await context.params).id);if(!result.success)throw new RequestError(404,"NOT_FOUND");return result.data;}
export function GET(request:Request,context:Context){return respond(async()=>getBusiness(await authorize(request),await idOf(context)));}
export function PATCH(request:Request,context:Context){return respond(async()=>updateBusiness(await authorize(request,true),await idOf(context),await parseBody(request,updateBusinessSchema)));}
