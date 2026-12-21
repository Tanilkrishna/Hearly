import { randomUUID } from "node:crypto";
import { activeOwner } from "@/modules/auth/server";
import { readAuthConfig } from "@/modules/auth/config";
import { BusinessError } from "./service";
import {safeDatabaseCode} from "@/infrastructure/database/conflicts";
import { log } from "@/infrastructure/logging/logger";
import {throttle} from "@/modules/security/quota";
import type { ZodType } from "zod";
export class RequestError extends Error {constructor(public status:number,public code:string){super(code);}}
export async function authorize(request:Request,mutation=false) {
  if(mutation && request.headers.get("origin")!==new URL(readAuthConfig().BETTER_AUTH_URL).origin)throw new RequestError(403,"ORIGIN_REJECTED");
  const user=await activeOwner(request.headers);
  if(!user)throw new RequestError(401,"UNAUTHENTICATED");
  await throttle(mutation?"ownerWrite":"ownerRead",user);
  return user;
}
export async function parseBody<T>(request:Request,schema:ZodType<T>,maxBytes=8192) {
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")throw new RequestError(415,"INVALID_CONTENT_TYPE");
  const length=request.headers.get("content-length");
  if(length&&(!/^\d+$/.test(length)||Number(length)>maxBytes))throw new RequestError(413,"BODY_TOO_LARGE");
  const reader=request.body?.getReader();if(!reader)throw new RequestError(400,"INVALID_BODY");
  const decoder=new TextDecoder();let text="",size=0,timedOut=false;
  const timer=setTimeout(()=>{timedOut=true;void reader.cancel().catch(()=>{});},10000);
  try {while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>maxBytes){await reader.cancel();throw new RequestError(413,"BODY_TOO_LARGE");}text+=decoder.decode(chunk.value,{stream:true});}if(timedOut)throw new RequestError(408,"BODY_TIMEOUT");text+=decoder.decode();}finally{clearTimeout(timer);reader.releaseLock();}
  let body:unknown;try{body=JSON.parse(text);}catch{throw new RequestError(400,"INVALID_JSON");}
  const parsed=schema.safeParse(body);if(!parsed.success)throw new RequestError(400,"INVALID_INPUT");
  return parsed.data;
}
export async function respond(fn:()=>Promise<unknown>,status=200) {
  const requestId=randomUUID(),headers={"Cache-Control":"no-store","X-Request-Id":requestId};
  try{return Response.json({success:true,data:await fn(),requestId},{status,headers});}
  catch(error){
    let code="UNAVAILABLE",status=503;
    if(error instanceof RequestError){code=error.code;status=error.status;}
    else if(error instanceof BusinessError){code=error.code;status=code==="NOT_FOUND"?404:code==="ALREADY_EXISTS"?409:403;}
    else log("error","business_request_failed",{requestId,process:"web",code:safeDatabaseCode(error)});
    return Response.json({success:false,error:{code,message:code},requestId},{status,headers});
  }
}
