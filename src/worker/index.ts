import "dotenv/config";
import {setTimeout as sleep} from "node:timers/promises";
import {checkDatabase} from "../infrastructure/database/readiness";
import {getDatabase} from "../infrastructure/database/client";
import {log} from "../infrastructure/logging/logger";
import {fixtureWorkerEnabled} from "../modules/ai/config";
import {createFixtureProvider} from "../modules/ai/fixture-provider";
import {processOne} from "../modules/ai/processor";
async function main(){
  let stopping=false;
  const stop=()=>{stopping=true;};
  process.once("SIGINT",stop);process.once("SIGTERM",stop);
  try{
    await checkDatabase();log("info","worker_foundation_ready",{process:"worker"});
    if(process.argv.includes("--check"))return;
    if(!fixtureWorkerEnabled()){log("warn","worker_processing_disabled",{process:"worker",code:"SYNTHETIC_MODE_REQUIRED"});process.exitCode=2;return;}
    const provider=createFixtureProvider();
    log("info","fixture_worker_started",{process:"worker"});
    do{
      try{const outcome=await processOne(provider);if(outcome==="IDLE"&&!process.argv.includes("--once"))await sleep(1000);else if(outcome!=="IDLE")log("info","fixture_job_outcome",{process:"worker",code:outcome});}
      catch{log("error","worker_iteration_failed",{process:"worker",code:"QUEUE_ERROR"});if(process.argv.includes("--once")){process.exitCode=1;break;}await sleep(2000);}
    }while(!stopping&&!process.argv.includes("--once"));
  }catch{log("error","worker_readiness_failed",{process:"worker",code:"DATABASE_NOT_READY"});process.exitCode=1;}
  finally{try{await getDatabase().$disconnect();}catch{}}
}
void main();
