import {respond,RequestError} from "@/modules/business/http";
import {tokenSchema} from "@/modules/feedback/contracts";
import {resolvePublicLink} from "@/modules/feedback/service";
import {throttle} from "@/modules/security/quota";
export const dynamic="force-dynamic";
export function GET(_request:Request,{params}:{params:Promise<{token:string}>}){return respond(async()=>{const {token}=await params;if(!tokenSchema.safeParse(token).success)throw new RequestError(404,"LINK_UNAVAILABLE");await throttle("publicConfig",token);return resolvePublicLink(token);});}
