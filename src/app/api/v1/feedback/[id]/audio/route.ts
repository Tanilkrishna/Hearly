export const dynamic="force-dynamic";
import {authorize,respond} from "@/modules/business/http";
import {query,resource} from "@/modules/owner/http";
import {getAudio} from "@/modules/owner/service";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  try {const bytes=await getAudio(await authorize(request),query(request).businessId,await resource(params));
    return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"audio/wav","Content-Length":String(bytes.length),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch(e){return respond(async()=>{throw e;});}
}
