import {z} from "zod";
import QRCode from "qrcode";
import {authorize,respond,RequestError} from "@/modules/business/http";
import {readAuthConfig} from "@/modules/auth/config";
import {getLink} from "@/modules/feedback/service";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  try{const owner=await authorize(request);const {id}=await params;if(!z.uuid().safeParse(id).success)throw new RequestError(404,"NOT_FOUND");
    const link=await getLink(owner,id);if(!link.active)throw new RequestError(404,"NOT_FOUND");
    const url=new URL("/f/"+link.publicToken,readAuthConfig().BETTER_AUTH_URL).href;
    const image=await QRCode.toBuffer(url,{width:420,margin:4,errorCorrectionLevel:"M"});
    return new Response(new Uint8Array(image),{headers:{"Content-Type":"image/png","Content-Disposition":'attachment; filename="hearly-feedback.png"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  }catch(error){return respond(async()=>{throw error;});}
}
