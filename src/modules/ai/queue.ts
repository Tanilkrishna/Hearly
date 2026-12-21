import {randomUUID} from "node:crypto";
import {Prisma} from "@/generated/prisma/client";
import {createDatabase,getDatabase} from "@/infrastructure/database/client";
import {JOB_LEASE_SECONDS,MAX_ATTEMPTS,DAILY_LIMITS} from "./config";
import {NOTICE_ID,AUDIO_NOTICE_ID} from "@/modules/feedback/notices";
import {ProviderError,type AiProvider} from "./contracts";
type DB=ReturnType<typeof createDatabase>;
export type Tx=Prisma.TransactionClient;
export type Claim={id:string;businessId:string;feedbackId:string;type:string;generation:number;attemptCount:number;leaseToken:string;fencingVersion:number};
export async function claimJob(db:DB=getDatabase()):Promise<Claim|null>{
  return db.$transaction(async tx=>{
    // Last crashed attempt: never reclaim indefinitely. Reservations remain charged.
    const exhausted=await tx.$queryRaw<{id:string}[]>`UPDATE "processing_jobs" SET "status"='FAILED',"last_error_code"='LEASE_EXHAUSTED',"lease_token"=NULL,"lease_expires_at"=NULL,"finished_at"=clock_timestamp()
      WHERE "status"='RUNNING' AND "lease_expires_at"<=clock_timestamp() AND "attempt_count">=${MAX_ATTEMPTS} RETURNING "id"`;
    if(exhausted.length)await tx.usageRecord.updateMany({where:{jobId:{in:exhausted.map(r=>r.id)},status:"RESERVED"},data:{status:"UNKNOWN"}});
    const token=randomUUID();
    const [job]=await tx.$queryRaw<Claim[]>`
      WITH candidate AS (
        SELECT "id" FROM "processing_jobs"
        WHERE "attempt_count"<${MAX_ATTEMPTS} AND (("status"='PENDING' AND "available_at"<=clock_timestamp()) OR ("status"='RUNNING' AND "lease_expires_at"<=clock_timestamp()))
        ORDER BY "available_at","id" FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "processing_jobs" j SET "status"='RUNNING',"lease_token"=${token}::uuid,"lease_expires_at"=clock_timestamp()+make_interval(secs=>${JOB_LEASE_SECONDS}::int),"fencing_version"=j."fencing_version"+1,"attempt_count"=j."attempt_count"+1,"finished_at"=NULL
      FROM candidate WHERE j."id"=candidate."id"
      RETURNING j."id",j."business_id" AS "businessId",j."feedback_id" AS "feedbackId",j."type",j."generation",j."attempt_count" AS "attemptCount",j."lease_token" AS "leaseToken",j."fencing_version" AS "fencingVersion"`;
    if(!job)return null;
    await tx.usageRecord.updateMany({where:{jobId:job.id,attempt:{lt:job.attemptCount},status:"RESERVED"},data:{status:"UNKNOWN"}});
    return job;
  });
}
// All mutations use the same fenced lock and DB clock. Lock feedback separately to serialize with privacy-generation updates.
export async function lockClaim(tx:Tx,claim:Claim){
  const rows=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "processing_jobs" WHERE "id"=${claim.id}::uuid AND "business_id"=${claim.businessId}::uuid AND "feedback_id"=${claim.feedbackId}::uuid AND "generation"=${claim.generation} AND "type"=${claim.type} AND "attempt_count"=${claim.attemptCount} AND "status"='RUNNING' AND "lease_token"=${claim.leaseToken}::uuid AND "fencing_version"=${claim.fencingVersion} AND "lease_expires_at">clock_timestamp() FOR UPDATE`;
  if(!rows.length)return null;
  const [feedback]=await tx.$queryRaw<{generation:number;privacyState:string}[]>`SELECT "generation","privacy_state" AS "privacyState" FROM "feedback" WHERE "id"=${claim.feedbackId}::uuid AND "business_id"=${claim.businessId}::uuid FOR UPDATE`;
  return feedback??null;
}
export async function consentValid(tx:Tx,claim:Claim){
  const row=await tx.feedback.findUnique({where:{id:claim.feedbackId},select:{contentType:true,session:{select:{consents:{select:{purpose:true,noticeVersionId:true,decision:true,withdrawnAt:true}}}}}});
  return Boolean(row?.session.consents.some(c=>c.purpose==="FEEDBACK_COLLECTION"&&c.noticeVersionId===NOTICE_ID&&c.decision&&!c.withdrawnAt)&&
    (row?.contentType!=="VOICE"||row.session.consents.some(c=>c.purpose==="AUDIO_RECORDING"&&c.noticeVersionId===AUDIO_NOTICE_ID&&c.decision&&!c.withdrawnAt)));
}
export async function cancelLocked(tx:Tx,claim:Claim,code="GENERATION_OR_CONSENT_CHANGED"){
  await tx.usageRecord.updateMany({where:{jobId:claim.id,attempt:claim.attemptCount,status:"RESERVED"},data:{status:"UNKNOWN"}});
  await tx.processingJob.update({where:{id:claim.id},data:{status:"CANCELLED",lastErrorCode:code,finishedAt:new Date(),leaseToken:null,leaseExpiresAt:null}});
}
export async function verifyClaim(tx:Tx,claim:Claim){
  const locked=await lockClaim(tx,claim);
  if(!locked)return false;
  if(locked.generation!==claim.generation||locked.privacyState!=="ACTIVE"||!(await consentValid(tx,claim))){await cancelLocked(tx,claim);return false;}
  return true;
}
export async function reserveUsage(db:DB,claim:Claim,provider:AiProvider,unit:"AUDIO_MS"|"TEXT_CHARS",quantity:number){
  if(!Number.isSafeInteger(quantity)||quantity<0)throw new ProviderError("INVALID_USAGE",false);
  const kind=unit==="AUDIO_MS"?"TRANSCRIBE_AUDIO":"ANALYZE_TEXT";
  if(kind!==claim.type)throw new ProviderError("WRONG_JOB_TYPE",false);
  const cost=provider.estimateCostMicros(kind,quantity);
  if(!Number.isSafeInteger(cost)||cost<0||cost>DAILY_LIMITS.costMicros)throw new ProviderError("BUDGET_EXCEEDED",false);
  return db.$transaction(async tx=>{
    if(!(await verifyClaim(tx,claim)))return false;
    const [date]=await tx.$queryRaw<{day:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date AS day`;
    const day=date.day;
    if(await tx.usageRecord.findUnique({where:{jobId_attempt:{jobId:claim.id,attempt:claim.attemptCount}},select:{id:true}}))throw new ProviderError("ATTEMPT_ALREADY_RESERVED",false);
    await tx.aiDailyBudget.upsert({where:{businessId_day:{businessId:claim.businessId,day}},create:{businessId:claim.businessId,day},update:{}});
    const audio=unit==="AUDIO_MS"?quantity:0,text=unit==="TEXT_CHARS"?quantity:0;
    const budget=await tx.aiDailyBudget.updateMany({where:{businessId:claim.businessId,day,attempts:{lt:DAILY_LIMITS.attempts},audioMs:{lte:DAILY_LIMITS.audioMs-audio},textChars:{lte:DAILY_LIMITS.textChars-text},reservedCostMicros:{lte:DAILY_LIMITS.costMicros-cost}},
      data:{attempts:{increment:1},audioMs:{increment:audio},textChars:{increment:text},reservedCostMicros:{increment:cost}}});
    if(budget.count!==1)throw new ProviderError("BUDGET_EXCEEDED",false);
    await tx.usageRecord.create({data:{businessId:claim.businessId,jobId:claim.id,attempt:claim.attemptCount,provider:provider.name,model:kind==="TRANSCRIBE_AUDIO"?provider.transcriptionModel:provider.analysisModel,unit,quantity,estimatedCostMicros:cost}});
    return true;
  });
}
export async function failJob(db:DB,claim:Claim,error:ProviderError){
  return db.$transaction(async tx=>{
    if(!(await verifyClaim(tx,claim)))return false;
    const code=/^[A-Z0-9_]{1,64}$/.test(error.code)?error.code:"PROCESSING_ERROR";
    const retry=error.retryable&&claim.attemptCount<MAX_ATTEMPTS;
    // A failed or timed-out dispatch may still have billed: never refund its reservation.
    await tx.usageRecord.updateMany({where:{jobId:claim.id,attempt:claim.attemptCount,status:"RESERVED"},data:{status:"UNKNOWN"}});
    const [time]=await tx.$queryRaw<{now:Date}[]>`SELECT clock_timestamp() AS now`;
    await tx.processingJob.update({where:{id:claim.id},data:{status:retry?"PENDING":"FAILED",lastErrorCode:code,availableAt:new Date(time.now.getTime()+5000*2**(claim.attemptCount-1)),finishedAt:retry?null:time.now,leaseToken:null,leaseExpiresAt:null}});
    return true;
  });
}
export async function finishLocked(tx:Tx,claim:Claim,metadata:{requestId?:string;reportedCostMicros?:number}){
  const requestId=metadata.requestId&&/^[A-Za-z0-9_-]{1,128}$/.test(metadata.requestId)?metadata.requestId:undefined;
  const amount=metadata.reportedCostMicros;
  if(amount!==undefined&&(!Number.isSafeInteger(amount)||amount<0||amount>2147483647))throw new ProviderError("INVALID_USAGE",true);
  const usage=await tx.usageRecord.updateMany({where:{jobId:claim.id,attempt:claim.attemptCount,status:"RESERVED"},data:{status:"SUCCEEDED",providerRequestId:requestId,reportedCostMicros:amount??null}});
  if(usage.count!==1)throw new ProviderError("USAGE_RESERVATION_MISSING",false);
  await tx.processingJob.update({where:{id:claim.id},data:{status:"SUCCEEDED",finishedAt:new Date(),lastErrorCode:null,leaseToken:null,leaseExpiresAt:null}});
}
