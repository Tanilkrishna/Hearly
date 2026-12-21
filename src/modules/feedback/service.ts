import {AdmissionBusy,feedbackWrites} from "@/infrastructure/database/admission";
import {createHash,createHmac,randomBytes} from "node:crypto";
import {databaseConflict,conflictBackoff} from "@/infrastructure/database/conflicts";
import {Prisma} from "@/generated/prisma/client";
import {getDatabase,createDatabase} from "@/infrastructure/database/client";
import {RequestError} from "@/modules/business/http";
import {validateAudio} from "@/modules/audio/validation";
import {sandboxCollectionEnabled} from "./config";
import {linkCreateSchema,sessionSchema,submitSchema,type StartSession,type SubmitFeedback} from "./contracts";
type DB=ReturnType<typeof createDatabase>;
type Tx=Prisma.TransactionClient;
import {NOTICE_ID,AUDIO_NOTICE_ID} from "./notices";
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const randomToken=()=>randomBytes(32).toString("base64url");
const scoped=(ownerId:string,businessId?:string)=>({...(businessId?{businessId}:{}),location:{status:"ACTIVE",business:{status:"ACTIVE",memberships:{some:{userId:ownerId,role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}}}}}});
const linkSelect={id:true,publicToken:true,label:true,active:true,createdAt:true,disabledAt:true} satisfies Prisma.FeedbackLinkSelect;
const liveLink={location:{include:{business:{include:{settings:true,memberships:{where:{role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}},select:{userId:true}}}}}}} satisfies Prisma.FeedbackLinkInclude;
type LiveLink=Prisma.FeedbackLinkGetPayload<{include:typeof liveLink}>;
function requireSandbox(){if(!sandboxCollectionEnabled())throw new RequestError(404,"COLLECTION_UNAVAILABLE");}
function eligible(link:LiveLink|null):link is LiveLink {
  return Boolean(link?.active&&link.location.status==="ACTIVE"&&link.location.business.status==="ACTIVE"&&link.location.business.memberships.length===1&&link.location.business.settings?.collectionEnabled&&link.location.business.settings.enabledMethods.some(m=>m==="TEXT"||m==="RATING"||m==="VOICE"));
}
function checkLink(link:LiveLink|null):LiveLink {
  if(!eligible(link))throw new RequestError(404,"LINK_UNAVAILABLE");
  return link;
}
function enabled(link:LiveLink){return link.location.business.settings!.enabledMethods.filter(m=>m==="TEXT"||m==="RATING"||m==="VOICE");}
async function serial<T>(db:DB,run:(tx:Tx)=>Promise<T>):Promise<T>{
  try{return await feedbackWrites.run(async()=>{
    for(let attempt=0;attempt<8;attempt++)try{return await db.$transaction(run,{isolationLevel:"Serializable",maxWait:10000,timeout:15000});}catch(error){if(!databaseConflict(error))throw error;if(attempt===7)throw new RequestError(409,"RETRY_CONFLICT");await conflictBackoff(attempt);}
    throw new RequestError(409,"RETRY_CONFLICT");
  });}catch(error){if(error instanceof AdmissionBusy)throw new RequestError(429,"WRITE_ADMISSION_BUSY");throw error;}
}
export async function listLinks(ownerId:string,db:DB=getDatabase()){
  return db.feedbackLink.findMany({where:scoped(ownerId),select:linkSelect,orderBy:{createdAt:"desc"},take:50});
}
export async function createLink(ownerId:string,input:unknown,db:DB=getDatabase()){
  const parsed=linkCreateSchema.parse(input);
  return serial(db,async tx=>{
    const location=await tx.businessLocation.findFirst({where:{businessId:parsed.businessId,status:"ACTIVE",business:{status:"ACTIVE",memberships:{some:{userId:ownerId,role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}}}}},select:{id:true}});
    if(!location)throw new RequestError(404,"NOT_FOUND");
    if(await tx.feedbackLink.count({where:{businessId:parsed.businessId}})>=50)throw new RequestError(409,"LINK_LIMIT");
    return tx.feedbackLink.create({data:{businessId:parsed.businessId,locationId:location.id,label:parsed.label,publicToken:randomToken()},select:linkSelect});
  });
}
export async function getLink(ownerId:string,id:string,db:DB=getDatabase()){
  const link=await db.feedbackLink.findFirst({where:{id,...scoped(ownerId)},select:linkSelect});
  if(!link)throw new RequestError(404,"NOT_FOUND");return link;
}
export async function disableLink(ownerId:string,id:string,db:DB=getDatabase()){
  return serial(db,async tx=>{
    const link=await tx.feedbackLink.findFirst({where:{id,...scoped(ownerId)},select:linkSelect});
    if(!link)throw new RequestError(404,"NOT_FOUND");
    if(!link.active)return link;
    return tx.feedbackLink.update({where:{id},data:{active:false,disabledAt:new Date()},select:linkSelect});
  });
}
export async function resolvePublicLink(publicToken:string,db:DB=getDatabase()){
  requireSandbox();
  const link=checkLink(await db.feedbackLink.findUnique({where:{publicToken},include:liveLink}));
  const notice=await db.privacyNoticeVersion.findUniqueOrThrow({where:{id:NOTICE_ID},select:{id:true,locale:true,content:true,version:true}});
  // Strict public projection, no business identifiers, contact info, address or settings.
  const audioNotice=enabled(link).includes("VOICE")?await db.privacyNoticeVersion.findUniqueOrThrow({where:{id:AUDIO_NOTICE_ID},select:{id:true,locale:true,content:true,version:true}}):null;
  return {businessName:link.location.business.name,locationName:link.location.name,defaultLanguage:link.location.business.defaultLanguage,methods:enabled(link),notice,audioNotice,maxAudioSeconds:link.location.business.settings!.maxAudioSeconds};
}
export async function startSession(input:StartSession,db:DB=getDatabase()){
  requireSandbox();const parsed=sessionSchema.parse(input);
  if(parsed.noticeVersionId!==NOTICE_ID || (parsed.audioConsent&&parsed.audioConsent.noticeVersionId!==AUDIO_NOTICE_ID))throw new RequestError(409,"NOTICE_CHANGED");
  return serial(db,async tx=>{
    const link=checkLink(await tx.feedbackLink.findUnique({where:{publicToken:parsed.publicToken},include:liveLink}));
    // Coarse per-link local test cap; production ingress/quota design remains a release gate.
    const now=new Date();
    if(await tx.feedbackSession.count({where:{linkId:link.id,startedAt:{gte:new Date(now.getTime()-3600000)}}})>=100)throw new RequestError(429,"SESSION_LIMIT");
    if(parsed.audioConsent&&!enabled(link).includes("VOICE"))throw new RequestError(422,"METHOD_UNAVAILABLE");
    const token=randomToken(),expiresAt=new Date(now.getTime()+15*60000);
    const row=await tx.feedbackSession.create({data:{linkId:link.id,tokenHash:hash(token),startedAt:now,expiresAt,language:parsed.language,consents:{create:[{noticeVersionId:NOTICE_ID,noticeLanguage:"en",purpose:"FEEDBACK_COLLECTION",decision:true},...(parsed.audioConsent?[{noticeVersionId:AUDIO_NOTICE_ID,noticeLanguage:"en",purpose:"AUDIO_RECORDING",decision:true}]:[])]}},select:{id:true}});
    return {sessionId:row.id,sessionToken:token,expiresAt:expiresAt.toISOString()};
  });
}
function receiptToken(sessionToken:string,id:string){return createHmac("sha256",sessionToken).update("hearly:receipt:v1:"+id).digest("base64url");}
function receipt(input:SubmitFeedback,id:string,submittedAt:Date){return {receiptId:id,privateCode:receiptToken(input.sessionToken,id),submittedAt:submittedAt.toISOString()};}
export async function submitFeedback(input:SubmitFeedback,db:DB=getDatabase()){
  requireSandbox();const parsed=submitSchema.parse(input);
  const digest=hash(JSON.stringify([parsed.contentType,parsed.rating,parsed.writtenText,...(parsed.contentType==="VOICE"?[parsed.audioAssetId]:[])]));
  return serial(db,async tx=>{
    const now=new Date();
    const session=await tx.feedbackSession.findFirst({where:{id:parsed.sessionId,tokenHash:hash(parsed.sessionToken)},include:{link:{include:liveLink},consents:true,feedback:{include:{accessToken:true}}}});
    if(!session)throw new RequestError(404,"SESSION_UNAVAILABLE");
    if(session.feedback){
      const prior=session.feedback;
      if(prior.submissionKey!==parsed.submissionKey||prior.payloadDigest!==digest)throw new RequestError(409,"SUBMISSION_CONFLICT");
      if(prior.privacyState!=="ACTIVE"||!prior.accessToken||prior.accessToken.revokedAt||prior.accessToken.expiresAt<=now||now.getTime()-prior.submittedAt.getTime()>86400000)throw new RequestError(404,"SESSION_UNAVAILABLE");
      return receipt(parsed,prior.id,prior.submittedAt);
    }
    if(session.expiresAt<=now||session.completedAt||!session.consents.some(c=>c.purpose==="FEEDBACK_COLLECTION"&&c.decision&&!c.withdrawnAt&&c.noticeVersionId===NOTICE_ID))throw new RequestError(404,"SESSION_UNAVAILABLE");
    const link=checkLink(session.link),methods=enabled(link);
    if(!methods.includes(parsed.contentType)||(parsed.rating!==null&&!methods.includes("RATING")))throw new RequestError(422,"METHOD_UNAVAILABLE");
    if(parsed.contentType==="VOICE"){
      if(!session.consents.some(c=>c.purpose==="AUDIO_RECORDING"&&c.decision&&!c.withdrawnAt&&c.noticeVersionId===AUDIO_NOTICE_ID))throw new RequestError(403,"AUDIO_CONSENT_REQUIRED");
      const asset=await tx.audioAsset.findFirst({where:{id:parsed.audioAssetId,sessionId:session.id,businessId:link.businessId,state:"STAGED",expiresAt:{gt:now}},select:{id:true,durationMs:true}});
      if(!asset)throw new RequestError(422,"AUDIO_UNAVAILABLE");
      if(asset.durationMs>link.location.business.settings!.maxAudioSeconds*1000)throw new RequestError(422,"AUDIO_TOO_LONG");
    }
    const other=await tx.feedback.findUnique({where:{businessId_submissionKey:{businessId:link.businessId,submissionKey:parsed.submissionKey}},select:{id:true}});
    if(other)throw new RequestError(409,"SUBMISSION_CONFLICT");
    const row=await tx.feedback.create({data:{businessId:link.businessId,locationId:link.locationId,linkId:link.id,sessionId:session.id,submissionKey:parsed.submissionKey,payloadDigest:digest,contentType:parsed.contentType,rating:parsed.rating,writtenText:parsed.writtenText,selectedLanguage:session.language,submittedAt:now},select:{id:true,submittedAt:true}});
    await tx.feedbackAccessToken.create({data:{feedbackId:row.id,tokenHash:hash(receiptToken(parsed.sessionToken,row.id)),expiresAt:new Date(now.getTime()+30*86400000)}});
    if(parsed.contentType==="VOICE"){
      const attached=await tx.audioAsset.updateMany({where:{id:parsed.audioAssetId,sessionId:session.id,state:"STAGED",expiresAt:{gt:now}},data:{state:"ATTACHED",feedbackId:row.id,expiresAt:new Date(now.getTime()+30*86400000)}});
      if(attached.count!==1)throw new RequestError(409,"AUDIO_UNAVAILABLE");
      await tx.processingJob.create({data:{businessId:link.businessId,feedbackId:row.id,type:"TRANSCRIBE_AUDIO",idempotencyKey:"TRANSCRIBE_AUDIO:"+row.id}});
    }else await tx.audioAsset.deleteMany({where:{sessionId:session.id,state:"STAGED"}});
    if(parsed.contentType==="TEXT")await tx.processingJob.create({data:{businessId:link.businessId,feedbackId:row.id,type:"ANALYZE_TEXT",idempotencyKey:"ANALYZE_TEXT:"+row.id}});
    await tx.feedbackSession.update({where:{id:session.id},data:{completedAt:now}});
    return receipt(parsed,row.id,row.submittedAt);
  });
}

// Validate the capability before parsing audio; revalidate inside the write transaction.
async function audioSession(id:string,token:string,db:DB|Tx) {
  requireSandbox();
  const session=await db.feedbackSession.findFirst({where:{id,tokenHash:hash(token)},include:{link:{include:liveLink},consents:true}});
  if(!session||session.completedAt||session.expiresAt<=new Date())throw new RequestError(404,"SESSION_UNAVAILABLE");
  if(!session.consents.some(c=>c.purpose==="FEEDBACK_COLLECTION"&&c.noticeVersionId===NOTICE_ID&&c.decision&&!c.withdrawnAt)||!session.consents.some(c=>c.purpose==="AUDIO_RECORDING"&&c.noticeVersionId===AUDIO_NOTICE_ID&&c.decision&&!c.withdrawnAt))throw new RequestError(403,"AUDIO_CONSENT_REQUIRED");
  const link=checkLink(session.link);
  if(!enabled(link).includes("VOICE"))throw new RequestError(422,"METHOD_UNAVAILABLE");
  return {session,link,maxSeconds:link.location.business.settings!.maxAudioSeconds};
}
export async function checkAudioSession(id:string,token:string,db:DB=getDatabase()){
  await audioSession(id,token,db);
}
const assetSelect={id:true,durationMs:true,sizeBytes:true,mime:true,sha256:true} satisfies Prisma.AudioAssetSelect;
export async function stageAudio(id:string,token:string,input:Uint8Array,mime:string,db:DB=getDatabase()){
  const pre=await audioSession(id,token,db);
  const validated=await validateAudio(input,mime,pre.maxSeconds);
  return serial(db,async tx=>{
    const {session,link,maxSeconds}=await audioSession(id,token,tx);
    if(validated.durationMs>maxSeconds*1000)throw new RequestError(422,"AUDIO_TOO_LONG");
    const existing=await tx.audioAsset.findUnique({where:{sessionId:id},select:{...assetSelect,state:true,expiresAt:true}});
    if(existing&&existing.state!=="STAGED")throw new RequestError(409,"AUDIO_ALREADY_ATTACHED");
    if(existing&&existing.sha256===validated.sha256&&existing.expiresAt>new Date())return {id:existing.id,durationMs:existing.durationMs,sizeBytes:existing.sizeBytes,mime:existing.mime,sha256:existing.sha256};
    if(existing)await tx.audioAsset.delete({where:{id:existing.id}});
    return tx.audioAsset.create({data:{...validated,sessionId:id,businessId:link.businessId,locationId:link.locationId,linkId:link.id,expiresAt:session.expiresAt},select:assetSelect});
  });
}
export async function discardAudio(id:string,token:string,db:DB=getDatabase()){
  requireSandbox();
  return serial(db,async tx=>{
    const session=await tx.feedbackSession.findFirst({where:{id,tokenHash:hash(token),completedAt:null},select:{id:true}});
    if(!session)throw new RequestError(404,"SESSION_UNAVAILABLE");
    await tx.audioAsset.deleteMany({where:{sessionId:id,state:"STAGED"}});
    return {discarded:true};
  });
}
// Safe, bounded staging cleanup for the sandbox: attached recordings are never removed here.
export async function cleanupExpiredStaging(db:DB=getDatabase()){
  requireSandbox();
  return serial(db,async tx=>{
    const rows=await tx.audioAsset.findMany({where:{state:"STAGED",expiresAt:{lte:new Date()}},select:{id:true},take:100,orderBy:{expiresAt:"asc"}});
    return tx.audioAsset.deleteMany({where:{id:{in:rows.map(r=>r.id)},state:"STAGED",expiresAt:{lte:new Date()}}});
  });
}
