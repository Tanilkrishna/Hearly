import "dotenv/config";
import {randomUUID} from "node:crypto";
import {performance} from "node:perf_hooks";
import {isolatedTestDatabase} from "../../src/config/env";
import {createDatabase} from "../../src/infrastructure/database/client";
const configured=process.env.TEST_DATABASE_URL;
const testUrl=isolatedTestDatabase({...process.env,DATABASE_URL:undefined});
const origin=process.env.BETTER_AUTH_URL;
const token=process.env.TEST_FEEDBACK_LINK_TOKEN;
if(!configured||!token||!origin||process.env.DATABASE_URL!==testUrl||!["127.0.0.1","localhost"].includes(new URL(testUrl).hostname)||new URL(origin).protocol!=="http:"||!["127.0.0.1","localhost"].includes(new URL(origin).hostname)||process.env.FEEDBACK_SANDBOX_ENABLED!=="true")throw Error("Requires the isolated loopback browser test server and seeded link.");
const db=createDatabase(testUrl);
type Sample={ms:number;status:number};
async function measured(path:string,body?:object){
 const start=performance.now(),r=await fetch(origin+path,{...(body?{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json",origin:origin!}}:{}),signal:AbortSignal.timeout(15000)});
 const json=await r.json();
 return {sample:{ms:performance.now()-start,status:r.status},data:json.data};
}
function summarize(samples:Sample[]){
 const sorted=samples.map(s=>s.ms).sort((a,b)=>a-b);
 return {n:samples.length,p50Ms:Math.round(sorted[Math.ceil(sorted.length*.5)-1]),p95Ms:Math.round(sorted[Math.ceil(sorted.length*.95)-1]),maxMs:Math.round(sorted.at(-1)!),statuses:Object.fromEntries([...new Set(samples.map(s=>s.status))].map(status=>[status,samples.filter(s=>s.status===status).length]))};
}
try{
 const p=await db.feedbackLink.findUniqueOrThrow({where:{publicToken:token},select:{id:true}});
 const config=await measured("/api/v1/public/feedback-links/"+token);
 if(config.sample.status!==200)throw Error("Config unavailable");
 const samples:Sample[]=[];
 for(let wave=0;wave<10;wave++)samples.push(...(await Promise.all(Array.from({length:10},()=>measured("/api/v1/public/feedback-links/"+token)))).map(r=>r.sample));
 const run="Synthetic load "+randomUUID();
 const attempts=await Promise.all(Array.from({length:10},async(_,i)=>{
   const session=await measured("/api/v1/public/feedback-sessions",{publicToken:token,noticeVersionId:config.data.notice.id,consent:true,language:"en"});
   if(session.sample.status!==201)throw Error("SESSION_STATUS_"+session.sample.status);
   const payload={sessionId:session.data.sessionId,sessionToken:session.data.sessionToken,submissionKey:randomUUID(),contentType:"TEXT",writtenText:run+" "+i,rating:4};
   const submission=await measured("/api/v1/public/feedback",payload);
   if(submission.sample.status!==201)throw Error("SUBMIT_STATUS_"+submission.sample.status);
   const retry=await measured("/api/v1/public/feedback",payload);
   if(retry.sample.status!==201)throw Error("RETRY_STATUS_"+retry.sample.status);if(retry.data.receiptId!==submission.data.receiptId)throw Error("RETRY_MISMATCH");
   return {session:session.sample,submission:submission.sample,retry:retry.sample};
 }));
 const persisted=await db.feedback.count({where:{linkId:p.id,writtenText:{startsWith:run}}});
 console.log(JSON.stringify({publicConfig:summarize(samples),sessions:summarize(attempts.map(a=>a.session)),submissions:summarize(attempts.map(a=>a.submission)),retries:summarize(attempts.map(a=>a.retry)),persisted},null,2));
 if(samples.some(s=>s.status!==200)||persisted!==10)process.exitCode=1;
}catch(e){const code=e instanceof Error&&/^(?:SESSION_STATUS_|SUBMIT_STATUS_|RETRY_STATUS_)\d{3}$|^RETRY_MISMATCH$/.test(e.message)?e.message:"SYNTHETIC_LOAD_FAILED";console.error(code);process.exitCode=1;}
finally{await db.$disconnect();}
