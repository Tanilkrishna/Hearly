import "dotenv/config";
import {getDatabase} from "../../src/infrastructure/database/client";
import {checkDatabase} from "../../src/infrastructure/database/readiness";
const db=getDatabase();
try{
 await checkDatabase();
 const report=await db.$transaction(async tx=>{
   await tx.$executeRaw`SET TRANSACTION READ ONLY`;
   const counts=await tx.$queryRaw<{feedback:number;active:number;expiredAudio:number;expiredCapabilities:number;expiredSessions:number;overdueJobs:number;failedJobs:number;staleGeneration:number;corrections:number}[]>`SELECT
   (SELECT count(*)::int FROM feedback) AS feedback,
   (SELECT count(*)::int FROM feedback WHERE privacy_state='ACTIVE') AS active,
   (SELECT count(*)::int FROM audio_assets WHERE expires_at<=now()) AS "expiredAudio",
   (SELECT count(*)::int FROM feedback_access_tokens WHERE expires_at<=now()) AS "expiredCapabilities",
   (SELECT count(*)::int FROM feedback_sessions WHERE expires_at<=now() AND completed_at IS NULL) AS "expiredSessions",
   (SELECT count(*)::int FROM processing_jobs WHERE status='RUNNING' AND lease_expires_at<=now()) AS "overdueJobs",
   (SELECT count(*)::int FROM processing_jobs WHERE status='FAILED') AS "failedJobs",
   (SELECT count(*)::int FROM processing_jobs j JOIN feedback f ON f.id=j.feedback_id WHERE j.status IN ('PENDING','RUNNING') AND (j.generation<>f.generation OR f.privacy_state<>'ACTIVE')) AS "staleGeneration",
   (SELECT count(*)::int FROM customer_corrections) AS corrections`;
   const queue=await tx.$queryRaw<{status:string;count:number}[]>`SELECT status,count(*)::int FROM processing_jobs GROUP BY status ORDER BY status`;
   const [clock]=await tx.$queryRaw<{timezone:string}[]>`SELECT current_setting('TimeZone') AS timezone`;
   return {schema:"ready",timezone:clock.timezone,...counts[0],queue};
 },{isolationLevel:"RepeatableRead"});
 console.log(JSON.stringify({success:true,...report},null,2));
 if(report.staleGeneration||report.overdueJobs||report.timezone!=="UTC")process.exitCode=2;
}catch{console.error(JSON.stringify({success:false,code:"DIAGNOSTIC_UNAVAILABLE"}));process.exitCode=1;}
finally{await db.$disconnect();}
