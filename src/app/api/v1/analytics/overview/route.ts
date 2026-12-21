export const dynamic="force-dynamic";
import {authorize,respond} from "@/modules/business/http";
import {query} from "@/modules/owner/http";
import {overview} from "@/modules/owner/service";
export function GET(request:Request){return respond(async()=>overview(await authorize(request),query(request)));}
