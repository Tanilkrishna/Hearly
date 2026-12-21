import { getAuth } from "@/modules/auth/server";
import { readAuthConfig } from "@/modules/auth/config";
import { handleAuthRequest } from "@/modules/auth/http";
import { log } from "@/infrastructure/logging/logger";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handler(request: Request) {
  try {
    return await handleAuthRequest(request,getAuth(),new URL(readAuthConfig().BETTER_AUTH_URL).origin);
  } catch {
    log("error","auth_unavailable",{process:"web",code:"AUTH_UNAVAILABLE"});
    return Response.json({message:"Authentication unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
export {handler as GET, handler as POST};
