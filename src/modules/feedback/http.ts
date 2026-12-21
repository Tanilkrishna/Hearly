import {readAuthConfig} from "@/modules/auth/config";
import {RequestError} from "@/modules/business/http";
export function checkPublicOrigin(request:Request){
  if(request.headers.get("origin")!==new URL(readAuthConfig().BETTER_AUTH_URL).origin)throw new RequestError(403,"ORIGIN_REJECTED");
}
