import {afterAll,beforeAll,expect,it,vi} from "vitest";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {isolatedTestDatabase} from "@/config/env";
import {createDatabase} from "@/infrastructure/database/client";
import {createBusiness,updateBusiness} from "@/modules/business/service";
import {createLink,resolvePublicLink,startSession,stageAudio,submitFeedback} from "@/modules/feedback/service";
import {createFixtureProvider} from "@/modules/ai/fixture-provider";
import {ProviderError} from "@/modules/ai/contracts";
import {claimJob,reserveUsage} from "@/modules/ai/queue";
import {completeAnalysis,processOne} from "@/modules/ai/processor";
import {toneWav} from "../fixtures/synthetic-audio";
let db:ReturnType<typeof createDatabase>,ownerId:string,businessId:string;
let link:Awaited<ReturnType<typeof createLink>>,publicLink:Awaited<ReturnType<typeof resolvePublicLink>>;
const profile={name:"Synthetic AI test",category:"SALON" as const,defaultLanguage:"te" as const,timezone:"Asia/Kolkata",locationName:"Test counter",address:null};
const fixture=createFixtureProvider();
async function textFeedback(text:string){
  const session=await startSession({publicToken:link.publicToken,noticeVersionId:publicLink.notice.id,consent:true,language:"te"},db);
  return (await submitFeedback({sessionId:session.sessionId,sessionToken:session.sessionToken,submissionKey:randomUUID(),contentType:"TEXT",writtenText:text,rating:null},db)).receiptId;
}
async function voiceFeedback(frequency:number){
  const session=await startSession({publicToken:link.publicToken,noticeVersionId:publicLink.notice.id,consent:true,language:"te",audioConsent:{noticeVersionId:publicLink.audioNotice!.id,consent:true}},db);
  const asset=await stageAudio(session.sessionId,session.sessionToken,toneWav(1,frequency),"audio/wav",db);
  const receipt=await submitFeedback({sessionId:session.sessionId,sessionToken:session.sessionToken,submissionKey:randomUUID(),contentType:"VOICE",audioAssetId:asset.id,rating:null,writtenText:null},db);
  return {id:receipt.receiptId,sha:asset.sha256};
}
beforeAll(async()=>{
  db=createDatabase(isolatedTestDatabase());vi.stubEnv("FEEDBACK_SANDBOX_ENABLED","true");vi.stubEnv("BETTER_AUTH_URL","http://127.0.0.1:3100");
  const owner=await db.user.create({data:{name:"Synthetic owner",email:randomUUID()+"@example.test",emailVerified:true}});ownerId=owner.id;
  const b=await createBusiness(ownerId,profile,db);businessId=b.id;
  await updateBusiness(ownerId,businessId,{...profile,enabledMethods:["TEXT","RATING","VOICE"],collectionEnabled:true},db);
  link=await createLink(ownerId,{businessId,label:"AI fixture"},db);publicLink=await resolvePublicLink(link.publicToken,db);
});
afterAll(async()=>{
 if(db){if(businessId){
   await db.complaint.deleteMany({where:{businessId}});await db.feedbackAnalysis.deleteMany({where:{businessId}});await db.transcription.deleteMany({where:{businessId}});await db.usageRecord.deleteMany({where:{businessId}});await db.aiDailyBudget.deleteMany({where:{businessId}});await db.processingJob.deleteMany({where:{businessId}});
   await db.audioAsset.deleteMany({where:{businessId}});await db.feedback.deleteMany({where:{businessId}});await db.consentRecord.deleteMany({where:{session:{link:{businessId}}}});await db.feedbackSession.deleteMany({where:{link:{businessId}}});await db.feedbackLink.deleteMany({where:{businessId}});await db.business.deleteMany({where:{id:businessId}});
 }if(ownerId)await db.user.deleteMany({where:{id:ownerId}});await db.$disconnect();}vi.unstubAllEnvs();
});
it("processes text and explicit voice fixtures, fences leases, retries, cancels stale results and enforces quota",async()=>{
  const textId=await textFeedback("Slow service, rude staff");
  expect(await processOne(fixture,db)).toBe("PROCESSED");
  const analysis=await db.feedbackAnalysis.findFirstOrThrow({where:{feedbackId:textId},include:{topics:true}});
  expect(analysis.provider).toBe("synthetic-fixture");expect(analysis.sentiment).toBe("NEGATIVE");expect(analysis.topics.length).toBeGreaterThan(0);
  expect(await db.complaint.count({where:{feedbackId:textId}})).toBe(1);
  const voice=await voiceFeedback(440);
  const provider=createFixtureProvider(new Map([[voice.sha,{text:"మంచి సేవ",language:"te",status:"READY"}]]));
  expect(await processOne(provider,db)).toBe("PROCESSED");expect(await processOne(provider,db)).toBe("PROCESSED");
  expect(await db.transcription.findFirst({where:{feedbackId:voice.id}})).toMatchObject({originalText:"మంచి సేవ",language:"te",provider:"synthetic-fixture"});
  expect(await db.feedbackAnalysis.findFirst({where:{feedbackId:voice.id}})).toMatchObject({sentiment:"POSITIVE"});
  expect(await db.processingJob.count({where:{feedbackId:voice.id,status:"SUCCEEDED"}})).toBe(2);
  const unmapped=await voiceFeedback(500);
  expect(await processOne(fixture,db)).toBe("RETRY_OR_FAILED");
  expect(await db.processingJob.findFirst({where:{feedbackId:unmapped.id}})).toMatchObject({status:"FAILED",lastErrorCode:"FIXTURE_AUDIO_UNMAPPED"});
  expect(await db.transcription.count({where:{feedbackId:unmapped.id}})).toBe(0);
  const silence=await voiceFeedback(600);
  expect(await processOne(createFixtureProvider(new Map([[silence.sha,{text:"",language:"unknown",status:"NO_SPEECH"}]])),db)).toBe("PROCESSED");
  expect(await db.processingJob.count({where:{feedbackId:silence.id}})).toBe(1);
  const cliId=await textFeedback("Good service");
  await new Promise<void>((resolve,reject)=>{
    const proc=spawn(process.execPath,["--import","tsx","src/worker/index.ts","--once"],{env:{...process.env,DATABASE_URL:isolatedTestDatabase(),AI_PIPELINE_MODE:"fixture",FEEDBACK_SANDBOX_ENABLED:"true",BETTER_AUTH_URL:"http://127.0.0.1:3100"},stdio:"ignore"});
    proc.on("error",reject);proc.on("exit",code=>code===0?resolve():reject(Error("Worker CLI failed: "+code)));
  });
  expect(await db.feedbackAnalysis.findFirst({where:{feedbackId:cliId}})).toMatchObject({sentiment:"POSITIVE",provider:"synthetic-fixture"});
  await expect(processOne({...fixture,fixture:false},db)).rejects.toThrow("EXTERNAL_PROVIDER_FORBIDDEN");
  const fencedId=await textFeedback("Good service");
  const concurrent=await Promise.all([claimJob(db),claimJob(db)]);
  const first=concurrent.find(Boolean)!;expect(concurrent.filter(Boolean)).toHaveLength(1);expect(first.feedbackId).toBe(fencedId);
  expect(await reserveUsage(db,first,fixture,"TEXT_CHARS",12)).toBe(true);
  await db.processingJob.update({where:{id:first.id},data:{leaseExpiresAt:new Date(Date.now()-1000)}});
  const second=await claimJob(db);expect(second?.id).toBe(first.id);expect(second?.fencingVersion).toBe(first.fencingVersion+1);
  const result=await fixture.analyze({text:"Good service",languageHint:"en"},new AbortController().signal);
  expect(await completeAnalysis(db,first,fixture,{text:"Good service",transcriptId:null},result)).toBe(false);
  expect(await reserveUsage(db,second!,fixture,"TEXT_CHARS",12)).toBe(true);
  expect(await completeAnalysis(db,second!,fixture,{text:"Good service",transcriptId:null},result)).toBe(true);
  expect(await db.feedbackAnalysis.count({where:{feedbackId:fencedId}})).toBe(1);
  expect(await db.usageRecord.findUnique({where:{jobId_attempt:{jobId:first.id,attempt:1}}})).toMatchObject({status:"UNKNOWN"});
  const retryId=await textFeedback("Bad service");
  const retryProvider={...fixture,analyze:async()=>{throw new ProviderError("TRANSIENT_TEST",true);}};
  for(let i=1;i<=3;i++){expect(await processOne(retryProvider,db)).toBe("RETRY_OR_FAILED");const job=await db.processingJob.findFirstOrThrow({where:{feedbackId:retryId}});expect(job.attemptCount).toBe(i);expect(job.status).toBe(i<3?"PENDING":"FAILED");if(i<3)await db.processingJob.update({where:{id:job.id},data:{availableAt:new Date(Date.now()-1000)}});}
  expect(await db.feedbackAnalysis.count({where:{feedbackId:retryId}})).toBe(0);
  const stale=await textFeedback("Good staff");const generationClaim=await claimJob(db);expect(generationClaim?.feedbackId).toBe(stale);
  await reserveUsage(db,generationClaim!,fixture,"TEXT_CHARS",10);
  await db.feedback.update({where:{id:stale},data:{generation:1,privacyState:"RESTRICTED"}});
  expect(await completeAnalysis(db,generationClaim!,fixture,{text:"Good staff",transcriptId:null},await fixture.analyze({text:"Good staff",languageHint:"en"},new AbortController().signal))).toBe(false);
  expect(await db.processingJob.findFirst({where:{feedbackId:stale}})).toMatchObject({status:"CANCELLED"});
  expect(await db.feedbackAnalysis.count({where:{feedbackId:stale}})).toBe(0);
  const exhausted=await textFeedback("Good quality");
  const crashed=await claimJob(db);expect(crashed?.feedbackId).toBe(exhausted);
  await reserveUsage(db,crashed!,fixture,"TEXT_CHARS",12);
  await db.processingJob.update({where:{id:crashed!.id},data:{attemptCount:3,leaseExpiresAt:new Date(Date.now()-1000)}});
  expect(await claimJob(db)).toBeNull();
  expect(await db.processingJob.findFirst({where:{feedbackId:exhausted}})).toMatchObject({status:"FAILED",lastErrorCode:"LEASE_EXHAUSTED"});
  expect(await db.usageRecord.findUnique({where:{jobId_attempt:{jobId:crashed!.id,attempt:1}}})).toMatchObject({status:"UNKNOWN"});
  const budgeted=await textFeedback("Good quality");await db.aiDailyBudget.updateMany({where:{businessId},data:{attempts:100}});
  let called=false;expect(await processOne({...fixture,analyze:async(...args)=>{called=true;return fixture.analyze(...args);}},db)).toBe("RETRY_OR_FAILED");expect(called).toBe(false);
  expect(await db.processingJob.findFirst({where:{feedbackId:budgeted}})).toMatchObject({status:"FAILED",lastErrorCode:"BUDGET_EXCEEDED"});
  expect(await processOne(fixture,db)).toBe("IDLE");
},60000);
