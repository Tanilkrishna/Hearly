import "dotenv/config";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";
import {startupOptions} from "../src/modules/release/local-runtime";
import {checkDatabase} from "../src/infrastructure/database/readiness";
import {getDatabase} from "../src/infrastructure/database/client";
async function main(){
 const options=startupOptions(process.argv.slice(2));
 try{await checkDatabase();}finally{await getDatabase().$disconnect();}
 if(!options.ledgerConfigured)console.warn("Local synthetic preview: deletion ledger is not configured; do not restore older snapshots into service.");
 const bin=createRequire(import.meta.url).resolve("next/dist/bin/next");
 const child=spawn(process.execPath,[bin,options.mode,"--hostname",options.hostname,"--port",String(options.port)],{stdio:"inherit",env:process.env});
 process.once("SIGINT",()=>child.kill("SIGINT"));process.once("SIGTERM",()=>child.kill("SIGTERM"));
 await new Promise<void>((resolve,reject)=>{child.on("error",reject);child.on("exit",(code,signal)=>{process.exitCode=code??(signal?1:0);resolve();});});
}
main().catch(()=>{console.error("LOCAL_STARTUP_BLOCKED: check loopback configuration, migrations and deletion replay readiness.");process.exitCode=1;});
