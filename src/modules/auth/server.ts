import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getDatabase, createDatabase } from "@/infrastructure/database/client";
import { createSmtpSender, type SendAuthEmail } from "@/infrastructure/email/smtp";
import { readAuthConfig, type AuthConfig } from "./config";
import { log } from "@/infrastructure/logging/logger";
import { APIError } from "better-auth/api";

export function createAuth(db: ReturnType<typeof createDatabase>, config: AuthConfig, send: SendAuthEmail) {
  const secure = new URL(config.BETTER_AUTH_URL).protocol === "https:";
  return betterAuth({
    appName: "Hearly", baseURL: config.BETTER_AUTH_URL, secret: config.BETTER_AUTH_SECRET,
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    advanced: { database:{ generateId:"uuid" }, useSecureCookies: secure, ipAddress: { ipAddressHeaders: ["x-hearly-verified-client-ip"] } },
    logger: { disabled: true },
    session: { expiresIn: 60*60*24*7, updateAge: 60*60*24, cookieCache:{enabled:false} },
    user: { additionalFields:{ status:{type:"string",required:false,defaultValue:"ACTIVE",input:false,returned:false} } },
    verification: { storeIdentifier: "hashed" },
    rateLimit: { enabled:true, storage:"database", window:60, max:100 },
    emailAndPassword: {
      enabled:true, minPasswordLength:12, maxPasswordLength:128, requireEmailVerification:true,
      autoSignIn:false, resetPasswordTokenExpiresIn:900, revokeSessionsOnPasswordReset:true,
      sendResetPassword: async ({user,url})=>{await send({to:user.email,url,purpose:"reset"});},
    },
    emailVerification: {
      sendOnSignUp:true, sendOnSignIn:true, autoSignInAfterVerification:false, expiresIn:900,
      sendVerificationEmail: async ({user,url})=>{await send({to:user.email,url,purpose:"verify"});},
    },
    databaseHooks: {
      session:{create:{before: async session=>{
        const user = await db.user.findUnique({where:{id:session.userId},select:{status:true,emailVerified:true}});
        if (!user || user.status !== "ACTIVE" || !user.emailVerified) throw new APIError("FORBIDDEN",{message:"Account unavailable"});
      }}},
    },
    onAPIError:{onError:()=>log("error","auth_request_failed",{process:"web",code:"AUTH_ERROR"})},
  });
}
let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  if (!instance) {
    const config = readAuthConfig();
    instance = createAuth(getDatabase(), config, createSmtpSender(config));
  }
  return instance;
}
export async function activeOwner(headers: Headers, auth=getAuth(), db=getDatabase()) {
  const session = await auth.api.getSession({headers});
  if (!session) return null;
  const user = await db.user.findUnique({where:{id:session.user.id},select:{id:true,status:true,emailVerified:true}});
  return user?.status === "ACTIVE" && user.emailVerified ? user.id : null;
}
