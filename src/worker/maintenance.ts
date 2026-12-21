import "dotenv/config";
import {setTimeout as sleep} from "node:timers/promises";
import {getDatabase} from "../infrastructure/database/client";
import {checkDatabase} from "../infrastructure/database/readiness";
import {cleanupRetention,requireLocalPrivacy} from "../modules/privacy/service";
async function main(){
 const db=getDatabase();let stop=false;
 process.once("SIGTERM",()=>{stop=true;});process.once("SIGINT",()=>{stop=true;});
 try{
   await checkDatabase();await requireLocalPrivacy(db);
   do{const counts=await cleanupRetention(db);console.log(JSON.stringify({event:"sandbox_retention_completed",...counts}));if(!process.argv.includes("--once")&&!stop)await sleep(60000);}
   while(!stop&&!process.argv.includes("--once"));
 }catch{console.error(JSON.stringify({event:"sandbox_retention_failed",code:"MAINTENANCE_UNAVAILABLE"}));process.exitCode=1;}
 finally{await db.$disconnect();}
}
void main();
