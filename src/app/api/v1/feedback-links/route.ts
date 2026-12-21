import {authorize,parseBody,respond} from "@/modules/business/http";
import {linkCreateSchema} from "@/modules/feedback/contracts";
import {createLink,listLinks} from "@/modules/feedback/service";
export const dynamic="force-dynamic";
export function GET(request:Request){return respond(async()=>listLinks(await authorize(request)));}
export function POST(request:Request){return respond(async()=>createLink(await authorize(request,true),await parseBody(request,linkCreateSchema)),201);}
