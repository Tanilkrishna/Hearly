import {createHash,createHmac,randomBytes} from "node:crypto";
import {Prisma} from "@/generated/prisma/client";
import {getDatabase,createDatabase} from "@/infrastructure/database/client";
import {RequestError} from "@/modules/business/http";
import {sandboxCollectionEnabled} from "./config";
import {linkCreateSchema,sessionSchema,submitSchema,type StartSession,type SubmitFeedback} from "./contracts";
type DB=ReturnType<typeof createDatabase>;
type Tx=Prisma.TransactionClient;
const NOTICE_ID="f392a716-eef8-4fb8-b855-11f845dad0e3";
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const randomToken=()=>randomBytes(32).toString("base64url");
const scoped=(ownerId:string,businessId?:string)=>({...(businessId?{businessId}:{}),location:{status:"ACTIVE",business:{status:"ACTIVE",memberships:{some:{userId:ownerId,role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}}}}}});
const linkSelect={id:true,publicToken:true,label:true,active:true,createdAt:true,disabledAt:true} satisfies Prisma.FeedbackLinkSelect;
const liveLink={location:{include:{business:{include:{settings:true,memberships:{where:{role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}},select:{userId:true}}}}}}} satisfies Prisma.FeedbackLinkInclude;
type LiveLink=Prisma.FeedbackLinkGetPayload<{include:typeof liveLink}>;
function requireSandbox(){if(!sandboxCollectionEnabled())throw new RequestError(404,"COLLECTION_UNAVAILABLE");}
function eligible(link:LiveLink|null):link is LiveLink {
  return Boolean(link?.active&&link.location.status==="ACTIVE"&&link.location.business.status==="ACTIVE"&&link.location.business.memberships.length===1&&link.location.business.settings?.collectionEnabled&&link.location.business.settings.enabledMethods.some(m=>m==="TEXT"||m==="RATING"));
}
function checkLink(link:LiveLink|null):LiveLink {
  if(!eligible(link))throw new RequestError(404,"LINK_UNAVAILABLE");
  return link;
}
function enabled(link:LiveLink){return link.location.business.settings!.enabledMethods.filter(m=>m==="TEXT"||m==="RATING");}
async function serial<T>(db:DB,run:(tx:Tx)=>Promise<T>):Promise<T>{
  for(let attempt=0;attempt<4;attempt++)try{return await db.$transaction(run,{isolationLevel:"Serializable"});}catch(error){if(!(error instanceof Prisma.PrismaClientKnownRequestError)||!["P2034","P2002"].includes(error.code))throw error;if(attempt===3)throw new RequestError(409,"RETRY_CONFLICT");}
  throw new RequestError(409,"RETRY_CONFLICT");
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
  return {businessName:link.location.business.name,locationName:link.location.name,defaultLanguage:link.location.business.defaultLanguage,methods:enabled(link),notice};
}
export async function startSession(input:StartSession,db:DB=getDatabase()){
  requireSandbox();const parsed=sessionSchema.parse(input);
  if(parsed.noticeVersionId!==NOTICE_ID)throw new RequestError(409,"NOTICE_CHANGED");
  return serial(db,async tx=>{
    const link=checkLink(await tx.feedbackLink.findUnique({where:{publicToken:parsed.publicToken},include:liveLink}));
    // Coarse per-link local test cap; production ingress/quota design remains a release gate.
    const now=new Date();
    if(await tx.feedbackSession.count({where:{linkId:link.id,startedAt:{gte:new Date(now.getTime()-3600000)}}})>=100)throw new RequestError(429,"SESSION_LIMIT");
    const token=randomToken(),expiresAt=new Date(now.getTime()+15*60000);
    const row=await tx.feedbackSession.create({data:{linkId:link.id,tokenHash:hash(token),startedAt:now,expiresAt,language:parsed.language,consent:{create:{noticeVersionId:NOTICE_ID,noticeLanguage:"en",purpose:"FEEDBACK_COLLECTION",decision:true}}},select:{id:true}});
    return {sessionId:row.id,sessionToken:token,expiresAt:expiresAt.toISOString()};
  });
}
function receiptToken(sessionToken:string,id:string){return createHmac("sha256",sessionToken).update("hearly:receipt:v1:"+id).digest("base64url");}
function receipt(input:SubmitFeedback,id:string,submittedAt:Date){return {receiptId:id,privateCode:receiptToken(input.sessionToken,id),submittedAt:submittedAt.toISOString()};}
export async function submitFeedback(input:SubmitFeedback,db:DB=getDatabase()){
  requireSandbox();const parsed=submitSchema.parse(input);
  const digest=hash(JSON.stringify([parsed.contentType,parsed.rating,parsed.writtenText]));
  return serial(db,async tx=>{
    const now=new Date();
    const session=await tx.feedbackSession.findFirst({where:{id:parsed.sessionId,tokenHash:hash(parsed.sessionToken)},include:{link:{include:liveLink},consent:true,feedback:{include:{accessToken:true}}}});
    if(!session)throw new RequestError(404,"SESSION_UNAVAILABLE");
    if(session.feedback){
      const prior=session.feedback;
      if(prior.submissionKey!==parsed.submissionKey||prior.payloadDigest!==digest)throw new RequestError(409,"SUBMISSION_CONFLICT");
      if(prior.privacyState!=="ACTIVE"||!prior.accessToken||prior.accessToken.revokedAt||prior.accessToken.expiresAt<=now||now.getTime()-prior.submittedAt.getTime()>86400000)throw new RequestError(404,"SESSION_UNAVAILABLE");
      return receipt(parsed,prior.id,prior.submittedAt);
    }
    if(session.expiresAt<=now||session.completedAt||!session.consent?.decision||session.consent.withdrawnAt||session.consent.noticeVersionId!==NOTICE_ID)throw new RequestError(404,"SESSION_UNAVAILABLE");
    const link=checkLink(session.link),methods=enabled(link);
    if(!methods.includes(parsed.contentType)||(parsed.rating!==null&&!methods.includes("RATING")))throw new RequestError(422,"METHOD_UNAVAILABLE");
    const other=await tx.feedback.findUnique({where:{businessId_submissionKey:{businessId:link.businessId,submissionKey:parsed.submissionKey}},select:{id:true}});
    if(other)throw new RequestError(409,"SUBMISSION_CONFLICT");
    const row=await tx.feedback.create({data:{businessId:link.businessId,locationId:link.locationId,linkId:link.id,sessionId:session.id,submissionKey:parsed.submissionKey,payloadDigest:digest,contentType:parsed.contentType,rating:parsed.rating,writtenText:parsed.writtenText,selectedLanguage:session.language,submittedAt:now},select:{id:true,submittedAt:true}});
    await tx.feedbackAccessToken.create({data:{feedbackId:row.id,tokenHash:hash(receiptToken(parsed.sessionToken,row.id)),expiresAt:new Date(now.getTime()+30*86400000)}});
    if(parsed.contentType==="TEXT")await tx.processingJob.create({data:{businessId:link.businessId,feedbackId:row.id,type:"ANALYZE_TEXT",idempotencyKey:"ANALYZE_TEXT:"+row.id}});
    await tx.feedbackSession.update({where:{id:session.id},data:{completedAt:now}});
    return receipt(parsed,row.id,row.submittedAt);
  });
}
