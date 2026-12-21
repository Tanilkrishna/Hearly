import {recordDeletionIntent,readDeletionIntents,journalConfig,assertJournalReconciled} from "./journal";
import {createHash} from "node:crypto";
import type {Prisma} from "@/generated/prisma/client";
import {databaseConflict,conflictBackoff} from "@/infrastructure/database/conflicts";
import {createDatabase,getDatabase} from "@/infrastructure/database/client";
import {RequestError} from "@/modules/business/http";
import {sandboxCollectionEnabled} from "@/modules/feedback/config";
import {type AccessInput,type PrivacyRequest,accessSchema,privacyRequestSchema} from "./contracts";
type DB=ReturnType<typeof createDatabase>;
type Tx=Prisma.TransactionClient;
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
export async function requireLocalPrivacy(db:DB|Tx){
  if(!sandboxCollectionEnabled())throw new RequestError(404,"PRIVACY_UNAVAILABLE");
  const [row]=await db.$queryRaw<{name:string}[]>`SELECT current_database() AS name`;
  if(!/^hearly_(?:dev|test(?:_[a-z0-9_]+)?)$/.test(row.name))throw new RequestError(404,"PRIVACY_UNAVAILABLE");
  if(process.env.DATABASE_URL){
    const url=new URL(process.env.DATABASE_URL);
    if(!["localhost","127.0.0.1"].includes(url.hostname))throw new RequestError(404,"PRIVACY_UNAVAILABLE");
  }
}
async function serial<T>(db:DB,fn:(tx:Tx)=>Promise<T>){
  for(let n=0;n<4;n++)try{return await db.$transaction(fn,{isolationLevel:"Serializable",timeout:15000});}catch(e){
    if(!databaseConflict(e))throw e;
    if(n===3)throw new RequestError(409,"RETRY_CONFLICT");await conflictBackoff(n);
  }
  throw new RequestError(409,"RETRY_CONFLICT");
}
async function capability(tx:Tx,input:AccessInput){
  const cap=await tx.feedbackAccessToken.findFirst({where:{feedbackId:input.receiptId,tokenHash:hash(input.privateCode),revokedAt:null,expiresAt:{gt:new Date()}},select:{feedbackId:true,tokenHash:true,expiresAt:true,feedback:{select:{id:true,businessId:true,sessionId:true,contentType:true,rating:true,writtenText:true,selectedLanguage:true,submittedAt:true,privacyState:true,generation:true}}}});
  if(!cap)throw new RequestError(404,"RECEIPT_UNAVAILABLE");
  return cap;
}
export async function accessFeedback(input:AccessInput,db:DB=getDatabase()){
  const v=accessSchema.parse(input);await requireLocalPrivacy(db);
  return db.$transaction(async tx=>{
    const cap=await capability(tx,v),f=cap.feedback;
    if(f.privacyState!=="ACTIVE")throw new RequestError(404,"RECEIPT_UNAVAILABLE");
    const corrections=await tx.customerCorrection.findMany({where:{feedbackId:f.id,businessId:f.businessId},orderBy:{id:"asc"},select:{text:true,createdAt:true}});
    const transcription=await tx.transcription.findFirst({where:{feedbackId:f.id,businessId:f.businessId,generation:f.generation},orderBy:{revision:"desc"},select:{originalText:true,language:true,status:true,provider:true}});
    const audio=await tx.audioAsset.findFirst({where:{feedbackId:f.id,businessId:f.businessId,state:"ATTACHED",expiresAt:{gt:new Date()}},select:{durationMs:true}});
    const consent=await tx.consentRecord.findMany({where:{sessionId:f.sessionId},select:{purpose:true,decision:true,recordedAt:true,withdrawnAt:true}});
    const allowed=consent.some(c=>c.purpose==="FEEDBACK_COLLECTION"&&c.decision&&!c.withdrawnAt);
    const audioAllowed=f.contentType!=="VOICE"||consent.some(c=>c.purpose==="AUDIO_RECORDING"&&c.decision&&!c.withdrawnAt);
    if(!allowed||!audioAllowed)throw new RequestError(404,"RECEIPT_UNAVAILABLE");
    return {receiptId:f.id,contentType:f.contentType,rating:f.rating,writtenText:f.writtenText,selectedLanguage:f.selectedLanguage,submittedAt:f.submittedAt,transcription,audio,corrections,consent,expiresAt:cap.expiresAt};
  },{isolationLevel:"RepeatableRead"});
}
// Lock jobs before feedback, matching worker's order. No external provider/storage in sandbox.
async function lockResource(tx:Tx,id:string){
  await tx.$queryRaw`SELECT id FROM processing_jobs WHERE feedback_id=${id}::uuid ORDER BY id FOR UPDATE`;
  const [row]=await tx.$queryRaw<{id:string;businessId:string;sessionId:string}[]>`SELECT id,business_id AS "businessId",session_id AS "sessionId" FROM feedback WHERE id=${id}::uuid FOR UPDATE`;
  return row;
}
async function purgeLocked(tx:Tx,f:{id:string;businessId:string;sessionId:string}){
  const where={feedbackId:f.id,businessId:f.businessId};
  await tx.feedback.update({where:{id:f.id},data:{privacyState:"RESTRICTED",generation:{increment:1}}});
  await tx.usageRecord.deleteMany({where:{businessId:f.businessId,job:{feedbackId:f.id}}});
  await tx.processingJob.deleteMany({where});
  await tx.ownerAction.deleteMany({where});await tx.customerCorrection.deleteMany({where});
  await tx.complaint.deleteMany({where});await tx.feedbackAnalysis.deleteMany({where});
  await tx.transcription.deleteMany({where});await tx.audioAsset.deleteMany({where});
  await tx.feedback.delete({where:{id:f.id}}); // cascades capability; session is removed to prevent retries
  await tx.consentRecord.deleteMany({where:{sessionId:f.sessionId}});
  await tx.feedbackSession.delete({where:{id:f.sessionId}});
}
export async function requestPrivacy(input:PrivacyRequest,db:DB=getDatabase()){
  const v=privacyRequestSchema.parse(input);await requireLocalPrivacy(db);
  return serial(db,async tx=>{
    if(v.action!=="CORRECT"){
      const prior=await tx.privacyReceipt.findFirst({where:{tokenHash:hash(v.privateCode),receiptId:v.receiptId,expiresAt:{gt:new Date()}}});
      if(prior)return {status:"COMPLETED",action:prior.action,completedAt:prior.completedAt};
    }
    const cap=await capability(tx,v);
    const f=await lockResource(tx,cap.feedbackId);
    if(!f)throw new RequestError(404,"RECEIPT_UNAVAILABLE");
    if(v.action==="CORRECT"){
      if(cap.feedback.privacyState!=="ACTIVE")throw new RequestError(404,"RECEIPT_UNAVAILABLE");
      const consents=await tx.consentRecord.findMany({where:{sessionId:f.sessionId,decision:true,withdrawnAt:null},select:{purpose:true}});
      if(!consents.some(c=>c.purpose==="FEEDBACK_COLLECTION")||(cap.feedback.contentType==="VOICE"&&!consents.some(c=>c.purpose==="AUDIO_RECORDING")))throw new RequestError(404,"RECEIPT_UNAVAILABLE");
      const existing=await tx.customerCorrection.findUnique({where:{feedbackId_requestKey:{feedbackId:f.id,requestKey:v.requestKey}}});
      if(existing){if(existing.text!==v.text)throw new RequestError(409,"REQUEST_CONFLICT");return {status:"RECORDED",action:v.action};}
      if(await tx.customerCorrection.count({where:{feedbackId:f.id}})>=5)throw new RequestError(429,"CORRECTION_LIMIT");
      // Serialize competing corrections and owner/worker writes. Original content remains immutable.
      await tx.feedback.update({where:{id:f.id},data:{reviewStatus:"NEW"}});
      await tx.customerCorrection.create({data:{feedbackId:f.id,businessId:f.businessId,requestKey:v.requestKey,text:v.text}});
      return {status:"RECORDED",action:v.action};
    }
    const now=new Date();
    await recordDeletionIntent(f,v.action);
    await tx.privacyReceipt.create({data:{tokenHash:cap.tokenHash,receiptId:f.id,action:v.action,completedAt:now,expiresAt:cap.expiresAt}});
    await purgeLocked(tx,f);
    return {status:"COMPLETED",action:v.action,completedAt:now};
  });
}
// Each batch is bounded. Retention based on initial sandbox policy; no real customer policy approved.
export async function cleanupRetention(db:DB=getDatabase(),limit=50){
  await requireLocalPrivacy(db);
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error("INVALID_BATCH");
  const old=await db.feedback.findMany({where:{submittedAt:{lte:new Date(Date.now()-365*86400000)}},select:{id:true},orderBy:{submittedAt:"asc"},take:limit});
  let purged=0;
  for(const {id} of old)purged+=await serial(db,async tx=>{
    const f=await lockResource(tx,id);if(!f)return 0;
    const row=await tx.feedback.findUniqueOrThrow({where:{id},select:{submittedAt:true}});
    if(row.submittedAt.getTime()>Date.now()-365*86400000)return 0;
    await recordDeletionIntent(f,"RETENTION");
    await purgeLocked(tx,f);return 1;
  });
  const counts=await serial(db,async tx=>{
    const now=new Date();
    const audio=await tx.audioAsset.findMany({where:{expiresAt:{lte:now}},select:{id:true},orderBy:{expiresAt:"asc"},take:limit});
    const audioCount=(await tx.audioAsset.deleteMany({where:{id:{in:audio.map(a=>a.id)},expiresAt:{lte:now}}})).count;
    const sessions=await tx.feedbackSession.findMany({where:{expiresAt:{lte:now},completedAt:null,feedback:null,audioAsset:null},select:{id:true},take:limit});
    const ids=sessions.map(s=>s.id);
    await tx.consentRecord.deleteMany({where:{sessionId:{in:ids},session:{completedAt:null,feedback:null}}});
    const sessionCount=(await tx.feedbackSession.deleteMany({where:{id:{in:ids},expiresAt:{lte:now},completedAt:null,feedback:null,audioAsset:null}})).count;
    const caps=await tx.feedbackAccessToken.findMany({where:{expiresAt:{lte:now}},select:{feedbackId:true},take:limit});
    const capabilityCount=(await tx.feedbackAccessToken.deleteMany({where:{feedbackId:{in:caps.map(c=>c.feedbackId)},expiresAt:{lte:now}}})).count;
    const receipts=await tx.privacyReceipt.findMany({where:{expiresAt:{lte:now}},select:{tokenHash:true},take:limit});
    const receiptCount=(await tx.privacyReceipt.deleteMany({where:{tokenHash:{in:receipts.map(r=>r.tokenHash)},expiresAt:{lte:now}}})).count;
    const quotas=await tx.requestQuota.findMany({where:{expiresAt:{lte:now}},select:{key:true},take:limit});
    const quotaCount=(await tx.requestQuota.deleteMany({where:{key:{in:quotas.map(q=>q.key)},expiresAt:{lte:now}}})).count;
    const jobs=await tx.processingJob.findMany({where:{status:{in:["SUCCEEDED","FAILED","CANCELLED"]},finishedAt:{lte:new Date(now.getTime()-30*86400000)}},select:{id:true},take:limit});
    const jobIds=jobs.map(j=>j.id);
    await tx.usageRecord.deleteMany({where:{jobId:{in:jobIds}}});
    const jobCount=(await tx.processingJob.deleteMany({where:{id:{in:jobIds},status:{in:["SUCCEEDED","FAILED","CANCELLED"]}}})).count;
    const budgets=await tx.aiDailyBudget.findMany({where:{day:{lt:new Date(now.getTime()-31*86400000)}},select:{businessId:true,day:true},take:limit});
    let budgetCount=0;for(const b of budgets)budgetCount+=(await tx.aiDailyBudget.deleteMany({where:{businessId:b.businessId,day:b.day}})).count;
    return {audioCount,sessionCount,capabilityCount,receiptCount,quotaCount,jobCount,budgetCount};
  });
  return {purged,...counts};
}
export async function accessAudio(input:AccessInput,db:DB=getDatabase()){
  const v=accessSchema.parse(input);await requireLocalPrivacy(db);
  return db.$transaction(async tx=>{
    const cap=await capability(tx,v),f=cap.feedback;
    const asset=await tx.audioAsset.findFirst({where:{feedbackId:f.id,businessId:f.businessId,state:"ATTACHED",expiresAt:{gt:new Date()},feedback:{privacyState:"ACTIVE",session:{AND:[{consents:{some:{purpose:"FEEDBACK_COLLECTION",decision:true,withdrawnAt:null}}},{consents:{some:{purpose:"AUDIO_RECORDING",decision:true,withdrawnAt:null}}}]}}},select:{bytes:true,mime:true}});
    if(!asset||asset.mime!=="audio/wav")throw new RequestError(404,"RECEIPT_UNAVAILABLE");
    return asset.bytes;
  },{isolationLevel:"RepeatableRead"});
}

// Offline recovery only. Every signature is verified before applying any deletion.
export async function replayDeletionJournal(db:DB=getDatabase()){
  await requireLocalPrivacy(db);
  const config=journalConfig();if(!config)throw Error("DELETION_LEDGER_NOT_CONFIGURED");
  const intents=await readDeletionIntents(config);
  let purged=0;
  for(const intent of intents)purged+=await serial(db,async tx=>{
    const f=await lockResource(tx,intent.feedbackId);
    if(f){
      if(f.businessId!==intent.businessId||f.sessionId!==intent.sessionId)throw Error("DELETION_REPLAY_SCOPE_CONFLICT");
      await purgeLocked(tx,f);return 1;
    }
    // An even older snapshot may contain the session but not its submitted feedback.
    await tx.$queryRaw`SELECT id FROM feedback_sessions WHERE id=${intent.sessionId}::uuid FOR UPDATE`;
    const session=await tx.feedbackSession.findUnique({where:{id:intent.sessionId},select:{id:true,link:{select:{businessId:true}},feedback:{select:{id:true}},completedAt:true}});
    if(!session)return 0;
    if(session.link.businessId!==intent.businessId||session.feedback)throw Error("DELETION_REPLAY_SCOPE_CONFLICT");
    await tx.audioAsset.deleteMany({where:{sessionId:session.id,businessId:intent.businessId,state:"STAGED"}});
    await tx.consentRecord.deleteMany({where:{sessionId:session.id}});
    await tx.feedbackSession.delete({where:{id:session.id}});return 1;
  });
  await assertJournalReconciled(db,config);
  return {entries:intents.length,purged};
}
