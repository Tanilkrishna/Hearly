import {readRuntimeEnv} from "@/config/env";
import {readAuthConfig} from "@/modules/auth/config";
import {journalConfig} from "@/modules/privacy/journal";
const loopback=(host:string)=>["localhost","127.0.0.1"].includes(host);
export function localRuntime(env:Record<string,string|undefined>=process.env){
 if(env.HEARLY_RELEASE_MODE&&env.HEARLY_RELEASE_MODE!=="local")throw Error("PUBLIC_RELEASE_NOT_APPROVED");
 const db=new URL(readRuntimeEnv(env).DATABASE_URL),config=readAuthConfig(env),origin=new URL(config.BETTER_AUTH_URL);
 if(!loopback(db.hostname)||!/^hearly_(?:dev|test(?:_[a-z0-9_]+)?)$/.test(decodeURIComponent(db.pathname.slice(1))))throw Error("LOCAL_DATABASE_REQUIRED");
 if(origin.protocol!=="http:"||!loopback(origin.hostname))throw Error("LOCAL_ORIGIN_REQUIRED");
 if(!loopback(config.SMTP_HOST))throw Error("LOCAL_SMTP_REQUIRED");
 if(!["disabled","fixture"].includes(env.AI_PIPELINE_MODE??"disabled"))throw Error("LIVE_AI_NOT_APPROVED");
 const ledger=journalConfig(env);
 return {port:Number(origin.port||80),ledgerConfigured:Boolean(ledger),collectionEnabled:env.FEEDBACK_SANDBOX_ENABLED==="true"};
}
export function startupOptions(args:string[],env:Record<string,string|undefined>=process.env){
 const runtime=localRuntime(env);
 let mode:"dev"|"start"="start",port=runtime.port;
 for(let i=0;i<args.length;i++){
   const arg=args[i];
   if(arg==="--dev"){mode="dev";continue;}
   if(arg==="--port"||arg==="-p"){
     const value=args[++i];if(!value||!/^\d+$/.test(value))throw Error("INVALID_LOCAL_PORT");port=Number(value);continue;
   }
   if(arg==="--hostname"||arg==="-H"){
     const value=args[++i];if(!value||!loopback(value))throw Error("NON_LOOPBACK_BIND_REJECTED");continue;
   }
   throw Error("UNSUPPORTED_STARTUP_FLAG");
 }
 if(!Number.isInteger(port)||port<1||port>65535||port!==runtime.port)throw Error("ORIGIN_PORT_MISMATCH");
 return {mode,port,hostname:"127.0.0.1",ledgerConfigured:runtime.ledgerConfigured};
}
export const productionBlockers=[
 "LIVE_AI_BENCHMARK_AND_VENDOR_APPROVAL","PRODUCTION_PRIVATE_OBJECT_STORAGE","PRIVACY_POLICY_AND_LEGAL_HOLDS",
 "INDEPENDENT_DURABLE_DELETION_LEDGER_AND_RESTORE_REPLAY","VERIFIED_INGRESS_AND_SECURITY_REVIEW",
 "SUSTAINED_LOAD_AND_DISASTER_RECOVERY","REAL_ANDROID_IOS_VALIDATION","DEPLOYMENT_AUTHORIZATION"
] as const;
