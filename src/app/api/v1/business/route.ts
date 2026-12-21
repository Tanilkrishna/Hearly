import { authorize, parseBody, respond } from "@/modules/business/http";
import { createBusinessSchema } from "@/modules/business/contracts";
import { createBusiness, listBusinesses } from "@/modules/business/service";
export const dynamic="force-dynamic";
export function GET(request:Request){return respond(async()=>listBusinesses(await authorize(request)));}
export function POST(request:Request){return respond(async()=>createBusiness(await authorize(request,true),await parseBody(request,createBusinessSchema)),201);}
