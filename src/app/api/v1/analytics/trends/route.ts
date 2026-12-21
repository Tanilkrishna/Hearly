import {authorize,respond} from "@/modules/business/http";
import {query} from "@/modules/owner/http";
import {overview} from "@/modules/owner/service";
export const dynamic="force-dynamic";
export function GET(request:Request){return respond(async()=>{const data=await overview(await authorize(request),query(request));return {range:data.range,trends:data.trends};});}
