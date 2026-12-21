export const dynamic="force-dynamic";
import {authorize,respond} from "@/modules/business/http";
import {query} from "@/modules/owner/http";
import {exportFeedback} from "@/modules/owner/service";
export async function GET(request:Request){
  try {const csv=await exportFeedback(await authorize(request),query(request));
    return new Response(csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="hearly-feedback.csv"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch(e){return respond(async()=>{throw e;});}
}
