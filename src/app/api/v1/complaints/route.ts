export const dynamic="force-dynamic";
import {authorize,respond} from "@/modules/business/http";
import {query} from "@/modules/owner/http";
import {listFeedback} from "@/modules/owner/service";
// Return only feedback with a complaint; optional status narrows the list.
export function GET(request:Request){return respond(async()=>{const owner=await authorize(request),q=query(request);return listFeedback(owner,q,undefined,true);});}
