// Explicitly creates two new local synthetic databases. Never drops or copies existing user data.
import {randomUUID,randomBytes} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {Client} from "pg";
import {createDatabase} from "@/infrastructure/database/client";
import {createBusiness,updateBusiness} from "@/modules/business/service";
import {createLink,resolvePublicLink,startSession,submitFeedback} from "@/modules/feedback/service";
import {requestPrivacy,replayDeletionJournal,accessFeedback} from "@/modules/privacy/service";
import {assertJournalReconciled} from "@/modules/privacy/journal";
if(process.argv[2]!=="--synthetic-only"||!process.env.TEST_DATABASE_URL)throw Error("Explicit synthetic-only confirmation and test URL required");
const adminUrl=new URL(process.env.TEST_DATABASE_URL);
if(!["localhost","127.0.0.1"].includes(adminUrl.hostname)||!/^\/hearly_test(?:_[a-z0-9_]+)?$/.test(adminUrl.pathname))throw Error("Loopback test database required");
const suffix=randomBytes(5).toString("hex"),sourceName="hearly_test_restore_src_"+suffix,targetName="hearly_test_restore_dst_"+suffix;
const sourceUrl=new URL(adminUrl),targetUrl=new URL(adminUrl);
sourceUrl.pathname="/"+sourceName;targetUrl.pathname="/"+targetName;adminUrl.pathname="/postgres";
const admin=new Client({connectionString:adminUrl.toString()});
const dir=await mkdtemp(join(tmpdir(),"hearly-restore-ledger-"));
Object.assign(process.env,{DATABASE_URL:sourceUrl.toString(),BETTER_AUTH_URL:"http://127.0.0.1:3100",FEEDBACK_SANDBOX_ENABLED:"true",HEARLY_RELEASE_MODE:"local",HEARLY_DELETION_LEDGER_DIR:dir,HEARLY_DELETION_LEDGER_KEY:randomBytes(32).toString("hex")});
let src:ReturnType<typeof createDatabase>|undefined,dst:ReturnType<typeof createDatabase>|undefined;
let sourceCreated=false,targetCreated=false;
try{
 await admin.connect();
 await admin.query('CREATE DATABASE "'+sourceName+'"');sourceCreated=true;
 execFileSync("pnpm",["db:migrate:test"],{env:{...process.env,TEST_DATABASE_URL:sourceUrl.toString(),DATABASE_URL:""},stdio:"pipe"});
 src=createDatabase(sourceUrl.toString());
 const owner=await src.user.create({data:{name:"Synthetic recovery",email:randomUUID()+"@example.test",emailVerified:true}});
 const profile={name:"Recovery rehearsal",category:"SALON" as const,defaultLanguage:"en" as const,timezone:"Asia/Kolkata",locationName:"Counter",address:null};
 const business=await createBusiness(owner.id,profile,src);
 await updateBusiness(owner.id,business.id,{...profile,enabledMethods:["TEXT","RATING"],collectionEnabled:true},src);
 const link=await createLink(owner.id,{businessId:business.id,label:"Restore drill"},src),p=await resolvePublicLink(link.publicToken,src);
 async function submit(writtenText:string){
  const session=await startSession({publicToken:link.publicToken,noticeVersionId:p.notice.id,consent:true,language:"en"},src!);
  return {sessionId:session.sessionId,...await submitFeedback({sessionId:session.sessionId,sessionToken:session.sessionToken,submissionKey:randomUUID(),contentType:"TEXT",writtenText,rating:4},src!)};
 }
 const remove=await submit("Synthetic deletion target"),keep=await submit("Synthetic control");
 await src.$disconnect();src=undefined;
 await admin.query('CREATE DATABASE "'+targetName+'" TEMPLATE "'+sourceName+'"');targetCreated=true;
 src=createDatabase(sourceUrl.toString());
 await requestPrivacy({receiptId:remove.receiptId,privateCode:remove.privateCode,action:"DELETE",confirm:true},src);
 if(await src.feedback.count({where:{id:remove.receiptId}}))throw Error("SOURCE_DELETE_FAILED");
 await src.$disconnect();src=undefined;
 process.env.DATABASE_URL=targetUrl.toString();
 dst=createDatabase(targetUrl.toString());
 if(await dst.feedback.count({where:{id:remove.receiptId}})!==1)throw Error("SNAPSHOT_NOT_STALE");
 let blocked=false;try{await assertJournalReconciled(dst);}catch(e){if(e instanceof Error&&e.message==="DELETION_REPLAY_REQUIRED")blocked=true;else throw e;}
 if(!blocked)throw Error("READINESS_NOT_BLOCKED");
 const replay=await replayDeletionJournal(dst),repeat=await replayDeletionJournal(dst);
 const removed=await dst.feedback.count({where:{id:remove.receiptId}})===0&&await dst.feedbackSession.count({where:{id:remove.sessionId}})===0;
 const control=(await accessFeedback({receiptId:keep.receiptId,privateCode:keep.privateCode},dst)).writtenText==="Synthetic control";
 if(!removed||!control||replay.purged!==1||repeat.purged!==0)throw Error("REPLAY_INVARIANT_FAILED");
 console.log(JSON.stringify({snapshot:"pre-deletion database clone",readinessBlocked:blocked,replay,repeat,removed,controlPreserved:control},null,2));
}finally{
 await src?.$disconnect();await dst?.$disconnect();
 if(targetCreated)await admin.query('DROP DATABASE "'+targetName+'"');
 if(sourceCreated)await admin.query('DROP DATABASE "'+sourceName+'"');
 await admin.end();await rm(dir,{recursive:true,force:true});
}
