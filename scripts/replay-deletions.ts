import "dotenv/config";
import {getDatabase} from "../src/infrastructure/database/client";
import {localRuntime} from "../src/modules/release/local-runtime";
import {replayDeletionJournal} from "../src/modules/privacy/service";
async function main(){
 localRuntime();
 if(!process.argv.includes("--offline-confirm"))throw Error("OFFLINE_CONFIRMATION_REQUIRED");
 try{console.log(JSON.stringify({success:true,...await replayDeletionJournal()}));}
 finally{await getDatabase().$disconnect();}
}
main().catch(()=>{console.error(JSON.stringify({success:false,code:"DELETION_REPLAY_BLOCKED"}));process.exitCode=1;});
