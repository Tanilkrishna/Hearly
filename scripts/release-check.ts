import "dotenv/config";
import {localRuntime,productionBlockers} from "../src/modules/release/local-runtime";
import {getDatabase} from "../src/infrastructure/database/client";
import {checkDatabase} from "../src/infrastructure/database/readiness";
async function main(){
 const local=localRuntime();
 try{
   await checkDatabase();
   console.log(JSON.stringify({localReady:true,ledgerConfigured:local.ledgerConfigured,syntheticCollection:local.collectionEnabled,productionReady:false,productionBlockers},null,2));
   if(process.argv.includes("--production"))process.exitCode=2;
 }finally{await getDatabase().$disconnect();}
}
main().catch(()=>{console.error(JSON.stringify({localReady:false,productionReady:false,code:"RELEASE_GATE_BLOCKED"}));process.exitCode=1;});
