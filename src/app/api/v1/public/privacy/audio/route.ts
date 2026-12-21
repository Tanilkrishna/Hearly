import {respond} from "@/modules/business/http";
import {readPrivacyAccess} from "@/modules/privacy/http";
import {accessAudio} from "@/modules/privacy/service";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  try{const audio=await accessAudio(await readPrivacyAccess(request));
    return new Response(new Uint8Array(audio),{headers:{"Content-Type":"audio/wav","Content-Length":String(audio.length),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch(e){return respond(async()=>{throw e;});}
}
