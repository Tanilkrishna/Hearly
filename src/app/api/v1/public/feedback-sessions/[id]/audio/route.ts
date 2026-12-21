import {z} from "zod";
import {respond,RequestError} from "@/modules/business/http";
import {checkPublicOrigin} from "@/modules/feedback/http";
import {tokenSchema} from "@/modules/feedback/contracts";
import {checkAudioSession,stageAudio,discardAudio} from "@/modules/feedback/service";
import {readBoundedAudio} from "@/modules/audio/validation";
import {throttle} from "@/modules/security/quota";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
async function authorize(request:Request,context:Context){
  checkPublicOrigin(request);
  const {id}=await context.params,header=request.headers.get("authorization");
  if(!z.uuid().safeParse(id).success||!header?.startsWith("Bearer ")||!tokenSchema.safeParse(header.slice(7)).success)throw new RequestError(404,"SESSION_UNAVAILABLE");
  return {id,token:header.slice(7)};
}
export function POST(request:Request,context:Context){return respond(async()=>{
  const {id,token}=await authorize(request,context);
  await throttle("audio",id);
  await checkAudioSession(id,token);
  const bytes=await readBoundedAudio(request);
  return stageAudio(id,token,bytes,request.headers.get("content-type")??"");
},201);}
export function DELETE(request:Request,context:Context){return respond(async()=>{
  const {id,token}=await authorize(request,context);await throttle("audio",id);return discardAudio(id,token);
});}
