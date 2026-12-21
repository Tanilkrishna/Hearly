import {Prisma} from "@/generated/prisma/client";
import {getDatabase,createDatabase} from "@/infrastructure/database/client";
import {getBusiness} from "@/modules/business/service";
import {RequestError} from "@/modules/business/http";
import {type OwnerQuery,decodeCursor,encodeCursor,csvCell,transitions,reviewSchema,complaintSchema,correctionSchema} from "./contracts";
import type {z} from "zod";
type DB=ReturnType<typeof createDatabase>;
type Tx=Prisma.TransactionClient;
type Row={customerCorrection:string|null;id:string;submittedAt:Date;contentType:string;rating:number|null;writtenText:string|null;reviewStatus:string;language:string;generation:number;linkLabel:string;transcript:string|null;originalTranscript:string|null;transcriptProvider:string|null;transcriptStatus:string|null;sentiment:string|null;sentimentSource:string|null;analysisId:string|null;summary:string|null;analysisProvider:string|null;complaintId:string|null;complaintStatus:string|null;priority:string|null;audioAvailable:boolean;processingStatus:string|null;correctionVersion:string;day:string};

function scope(owner:string,business:string):Prisma.FeedbackWhereInput{
  return {businessId:business,privacyState:"ACTIVE",link:{location:{business:{status:"ACTIVE",memberships:{some:{userId:owner,status:"ACTIVE",role:"OWNER",user:{status:"ACTIVE",emailVerified:true}}}}}},session:{consents:{some:{purpose:"FEEDBACK_COLLECTION",decision:true,withdrawnAt:null}}},OR:[{contentType:{not:"VOICE"}},{session:{consents:{some:{purpose:"AUDIO_RECORDING",decision:true,withdrawnAt:null}}}}]};
}
async function snapshot<T>(db:DB,fn:(tx:Tx)=>Promise<T>){return db.$transaction(fn,{isolationLevel:"RepeatableRead"});}
async function mutate<T>(db:DB,fn:(tx:Tx)=>Promise<T>){
  try{return await db.$transaction(fn,{isolationLevel:"Serializable"});}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2034")throw new RequestError(409,"STALE_UPDATE");throw e;}
}
function bounds(q:OwnerQuery,zone:string){
  // Convert local calendar days in SQL; exclusive end avoids DST/last-millisecond errors.
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const to=q.to??today;
  const from=q.from??new Date(Date.parse(to)-29*86400000).toISOString().slice(0,10);
  if(from>to||Date.parse(to)-Date.parse(from)>365*86400000)throw new RequestError(400,"INVALID_DATE_RANGE");
  return {from,to,zone};
}
function base(owner:string,business:string,b?:ReturnType<typeof bounds>,id?:string){
  return Prisma.sql`WITH current_feedback AS (
    SELECT f.id,f.submitted_at AS "submittedAt",f.content_type AS "contentType",f.rating,f.written_text AS "writtenText",f.review_status AS "reviewStatus",f.selected_language AS language,f.generation,l.label AS "linkLabel",
      cc.text AS "customerCorrection",COALESCE(tc.value,t.original_text) AS transcript,t.original_text AS "originalTranscript",t.provider AS "transcriptProvider",t.status AS "transcriptStatus",
      CASE WHEN cc.id IS NOT NULL THEN NULL WHEN sc.id IS NOT NULL AND (tc.id IS NULL OR sc.id>tc.id) THEN sc.value WHEN tc.id IS NULL THEN a.sentiment END AS sentiment,
      CASE WHEN cc.id IS NOT NULL THEN NULL WHEN sc.id IS NOT NULL AND (tc.id IS NULL OR sc.id>tc.id) THEN 'owner' WHEN tc.id IS NULL THEN a.provider END AS "sentimentSource",
      CASE WHEN tc.id IS NULL AND cc.id IS NULL THEN a.id END AS "analysisId",CASE WHEN tc.id IS NULL AND cc.id IS NULL THEN a.summary END AS summary,a.provider AS "analysisProvider",
      c.id AS "complaintId",c.status AS "complaintStatus",c.priority,
      EXISTS(SELECT 1 FROM audio_assets aa WHERE aa.feedback_id=f.id AND aa.business_id=f.business_id AND aa.state='ATTACHED' AND aa.expires_at>now()
        AND EXISTS(SELECT 1 FROM consent_records cr WHERE cr.session_id=f.session_id AND cr.purpose='AUDIO_RECORDING' AND cr.decision AND cr.withdrawn_at IS NULL)) AS "audioAvailable",
      (SELECT j.status FROM processing_jobs j WHERE j.feedback_id=f.id AND j.generation=f.generation ORDER BY CASE WHEN j.type='ANALYZE_TEXT' THEN 0 ELSE 1 END LIMIT 1) AS "processingStatus",
      GREATEST(COALESCE(tc.id,0),COALESCE(sc.id,0))::text AS "correctionVersion",
      to_char(f.submitted_at AT TIME ZONE b.timezone,'YYYY-MM-DD') AS day
    FROM feedback f JOIN feedback_links l ON l.id=f.link_id JOIN businesses b ON b.id=f.business_id
    JOIN business_memberships m ON m.business_id=b.id JOIN users u ON u.id=m.user_id
    LEFT JOIN LATERAL (SELECT * FROM transcriptions WHERE feedback_id=f.id AND generation=f.generation ORDER BY revision DESC LIMIT 1) t ON true
    LEFT JOIN LATERAL (SELECT * FROM feedback_analyses WHERE feedback_id=f.id AND generation=f.generation AND (f.content_type='TEXT' OR source_transcript_id=t.id) ORDER BY revision DESC LIMIT 1) a ON true
    LEFT JOIN LATERAL (SELECT id,value FROM owner_actions WHERE feedback_id=f.id AND generation=f.generation AND kind='TRANSCRIPT' ORDER BY id DESC LIMIT 1) tc ON true
    LEFT JOIN LATERAL (SELECT id,value FROM owner_actions WHERE feedback_id=f.id AND generation=f.generation AND kind='SENTIMENT' ORDER BY id DESC LIMIT 1) sc ON true
    LEFT JOIN LATERAL (SELECT id,text FROM customer_corrections WHERE feedback_id=f.id ORDER BY id DESC LIMIT 1) cc ON true
    LEFT JOIN complaints c ON c.feedback_id=f.id
    WHERE f.business_id=${business}::uuid AND m.user_id=${owner}::uuid AND m.role='OWNER' AND m.status='ACTIVE' AND u.status='ACTIVE' AND u.email_verified AND b.status='ACTIVE' AND f.privacy_state='ACTIVE'
      AND EXISTS(SELECT 1 FROM consent_records cr WHERE cr.session_id=f.session_id AND cr.purpose='FEEDBACK_COLLECTION' AND cr.decision AND cr.withdrawn_at IS NULL)
      AND (f.content_type<>'VOICE' OR EXISTS(SELECT 1 FROM consent_records cr WHERE cr.session_id=f.session_id AND cr.purpose='AUDIO_RECORDING' AND cr.decision AND cr.withdrawn_at IS NULL))
      ${b?Prisma.sql`AND f.submitted_at>= (${b.from}::date::timestamp AT TIME ZONE ${b.zone}) AND f.submitted_at< ((${b.to}::date+1)::timestamp AT TIME ZONE ${b.zone})`:Prisma.empty}
      ${id?Prisma.sql`AND f.id=${id}::uuid`:Prisma.empty}
  )`;
}
function filters(q:OwnerQuery){
  return Prisma.sql`WHERE true
  ${q.method?Prisma.sql`AND "contentType"=${q.method}`:Prisma.empty}
  ${q.review?Prisma.sql`AND "reviewStatus"=${q.review}`:Prisma.empty}
  ${q.sentiment==="PENDING"?Prisma.sql`AND sentiment IS NULL`:q.sentiment?Prisma.sql`AND sentiment=${q.sentiment}`:Prisma.empty}
  ${q.complaint?Prisma.sql`AND "complaintStatus"=${q.complaint}`:Prisma.empty}
  ${q.q?Prisma.sql`AND position(lower(${q.q}) in lower(concat_ws(' ',"writtenText",transcript,"linkLabel","customerCorrection")))>0`:Prisma.empty}`;
}
type InboxRow=Pick<Row,"customerCorrection"|"id"|"submittedAt"|"contentType"|"rating"|"writtenText"|"reviewStatus"|"transcript"|"sentiment"|"sentimentSource"|"complaintStatus"|"linkLabel">;
export async function listFeedback(owner:string,q:OwnerQuery,db:DB=getDatabase(),complaintsOnly=false){
  return snapshot(db,async tx=>{
    const business=await getBusiness(owner,q.businessId,tx as DB),b=bounds(q,business.timezone);
    const cursor=q.cursor?decodeCursor(q.cursor):null;
    if(q.cursor&&!cursor)throw new RequestError(400,"INVALID_CURSOR");
    const rows=await tx.$queryRaw<InboxRow[]>`${base(owner,q.businessId,b)} SELECT id,"submittedAt","contentType",rating,"writtenText","reviewStatus",transcript,"customerCorrection",sentiment,"sentimentSource","complaintStatus","linkLabel" FROM current_feedback ${filters(q)}
      ${complaintsOnly?Prisma.sql`AND "complaintId" IS NOT NULL`:Prisma.empty}
      ${cursor?Prisma.sql`AND ("submittedAt",id)<(${cursor[0]}::timestamptz,${cursor[1]}::uuid)`:Prisma.empty}
      ORDER BY "submittedAt" DESC,id DESC LIMIT ${q.limit+1}`;
    const items=rows.slice(0,q.limit);
    return {items,nextCursor:rows.length>q.limit?encodeCursor(items[items.length-1]):null,range:b};
  });
}
async function detail(tx:Tx,owner:string,business:string,id:string){
  const [row]=await tx.$queryRaw<Row[]>`${base(owner,business,undefined,id)} SELECT * FROM current_feedback`;
  if(!row)throw new RequestError(404,"NOT_FOUND");
  const topics=row.analysisId?await tx.feedbackTopic.findMany({where:{analysisId:row.analysisId},select:{code:true,sentiment:true,evidence:true}}):[];
  const actions=await tx.ownerAction.findMany({where:{feedbackId:id,businessId:business,generation:row.generation},orderBy:{id:"desc"},take:50,select:{kind:true,value:true,priorValue:true,note:true,createdAt:true}});
  const customerCorrections=await tx.customerCorrection.findMany({where:{feedbackId:id,businessId:business},orderBy:{id:"asc"},select:{text:true,createdAt:true}});
  return {...row,topics,actions,customerCorrections};
}
export async function getFeedback(owner:string,business:string,id:string,db:DB=getDatabase()){return snapshot(db,tx=>detail(tx,owner,business,id));}
export async function getAudio(owner:string,business:string,id:string,db:DB=getDatabase()){
  return snapshot(db,async tx=>{
    const asset=await tx.audioAsset.findFirst({where:{businessId:business,feedbackId:id,state:"ATTACHED",expiresAt:{gt:new Date()},feedback:{...scope(owner,business),session:{consents:{some:{purpose:"FEEDBACK_COLLECTION",decision:true,withdrawnAt:null},},AND:[{consents:{some:{purpose:"AUDIO_RECORDING",decision:true,withdrawnAt:null}}}]}}},select:{bytes:true,mime:true}});
    if(!asset||asset.mime!=="audio/wav")throw new RequestError(404,"NOT_FOUND");
    return asset.bytes;
  });
}
async function accessible(tx:Tx,owner:string,business:string,id:string){
  const row=await tx.feedback.findFirst({where:{id,...scope(owner,business)},select:{id:true,generation:true,contentType:true,reviewStatus:true}});
  if(!row)throw new RequestError(404,"NOT_FOUND");
  return row;
}
export async function reviewFeedback(owner:string,id:string,input:z.infer<typeof reviewSchema>,db:DB=getDatabase()){
  return mutate(db,async tx=>{
    const f=await accessible(tx,owner,input.businessId,id);
    if(f.reviewStatus!==input.expected)throw new RequestError(409,"STALE_UPDATE");
    if(f.reviewStatus!==input.status){
      await tx.feedback.update({where:{id},data:{reviewStatus:input.status}});
      await tx.ownerAction.create({data:{businessId:input.businessId,feedbackId:id,actorId:owner,generation:f.generation,kind:"REVIEW",value:input.status,priorValue:f.reviewStatus}});
    }
    return {status:input.status};
  });
}
export async function changeComplaint(owner:string,id:string,input:z.infer<typeof complaintSchema>,db:DB=getDatabase()){
  return mutate(db,async tx=>{
    const c=await tx.complaint.findFirst({where:{id,businessId:input.businessId,feedback:scope(owner,input.businessId)},select:{id:true,status:true,feedbackId:true,feedback:{select:{generation:true}}}});
    if(!c)throw new RequestError(404,"NOT_FOUND");
    if(c.status!==input.expected)throw new RequestError(409,"STALE_UPDATE");
    if(!transitions[c.status]?.includes(input.status)&&!(c.status===input.status&&input.note))throw new RequestError(422,"INVALID_TRANSITION");
    await tx.complaint.update({where:{id},data:{status:input.status}});
    await tx.ownerAction.create({data:{businessId:input.businessId,feedbackId:c.feedbackId,actorId:owner,generation:c.feedback.generation,kind:"COMPLAINT",value:input.status,priorValue:c.status,note:input.note||null}});
    return {status:input.status};
  });
}
export async function correctFeedback(owner:string,id:string,input:z.infer<typeof correctionSchema>,db:DB=getDatabase()){
  return mutate(db,async tx=>{
    const f=await accessible(tx,owner,input.businessId,id);
    const d=await detail(tx,owner,input.businessId,id);
    if(d.customerCorrections.length)throw new RequestError(422,"CUSTOMER_CORRECTION_PENDING");
    if(d.correctionVersion!==input.expectedVersion)throw new RequestError(409,"STALE_UPDATE");
    if(input.kind==="TRANSCRIPT"?f.contentType!=="VOICE":f.contentType==="RATING")throw new RequestError(422,"INVALID_CORRECTION");
    // Serialize owner revisions on the feedback row. Model output is immutable.
    await tx.feedback.update({where:{id},data:{reviewStatus:f.reviewStatus}});
    const action=await tx.ownerAction.create({data:{businessId:input.businessId,feedbackId:id,actorId:owner,generation:f.generation,kind:input.kind,value:input.value}});
    return {correctionVersion:String(action.id)};
  });
}
export async function overview(owner:string,q:OwnerQuery,db:DB=getDatabase()){
  return snapshot(db,async tx=>{
    const business=await getBusiness(owner,q.businessId,tx as DB),b=bounds(q,business.timezone);
    const c=base(owner,q.businessId,b);
    const [totals]=await tx.$queryRaw<{total:number;rated:number;averageRating:number|null;voice:number;known:number;positive:number;negative:number;neutral:number;mixed:number;fixture:number;complaints:number;resolved:number;open:number;unreviewed:number}[]>`${c}
      SELECT count(*)::int total,count(rating)::int rated,avg(rating)::float8 "averageRating",count(*) FILTER(WHERE "contentType"='VOICE')::int voice,
      count(*) FILTER(WHERE sentiment IN ('POSITIVE','NEGATIVE','NEUTRAL','MIXED'))::int known,
      count(*) FILTER(WHERE sentiment='POSITIVE')::int positive,count(*) FILTER(WHERE sentiment='NEGATIVE')::int negative,
      count(*) FILTER(WHERE sentiment='NEUTRAL')::int neutral,count(*) FILTER(WHERE sentiment='MIXED')::int mixed,
      count(*) FILTER(WHERE "sentimentSource"='synthetic-fixture')::int fixture,
      count("complaintId")::int complaints,count(*) FILTER(WHERE "complaintStatus"='RESOLVED')::int resolved,
      count(*) FILTER(WHERE "complaintStatus" IN ('NEW','ACKNOWLEDGED','IN_PROGRESS'))::int open,
      count(*) FILTER(WHERE "reviewStatus"='NEW')::int unreviewed FROM current_feedback`;
    const trends=await tx.$queryRaw<{day:string;count:number}[]>`${c} SELECT day,count(*)::int FROM current_feedback GROUP BY day ORDER BY day`;
    const topics=await tx.$queryRaw<{code:string;count:number}[]>`${c} SELECT t.code,count(DISTINCT f.id)::int FROM current_feedback f JOIN feedback_topics t ON t.analysis_id=f."analysisId" GROUP BY t.code ORDER BY count(*) DESC,t.code`;
    const [sessions]=await tx.$queryRaw<{eligible:number;completed:number}[]>`SELECT count(*)::int eligible,count(*) FILTER(WHERE s.completed_at IS NOT NULL AND EXISTS(SELECT 1 FROM feedback f WHERE f.session_id=s.id AND f.privacy_state='ACTIVE' AND (f.content_type<>'VOICE' OR EXISTS(SELECT 1 FROM consent_records cr2 WHERE cr2.session_id=s.id AND cr2.purpose='AUDIO_RECORDING' AND cr2.decision AND cr2.withdrawn_at IS NULL))))::int completed
      FROM feedback_sessions s JOIN feedback_links l ON l.id=s.link_id WHERE l.business_id=${q.businessId}::uuid AND s.started_at>=(${b.from}::date::timestamp AT TIME ZONE ${b.zone}) AND s.started_at<((${b.to}::date+1)::timestamp AT TIME ZONE ${b.zone})
      AND EXISTS(SELECT 1 FROM consent_records cr WHERE cr.session_id=s.id AND cr.purpose='FEEDBACK_COLLECTION' AND cr.decision AND cr.withdrawn_at IS NULL)`;
    return {range:b,...totals,trends,topics,sessions,responseRate:null};
  });
}
export async function exportFeedback(owner:string,q:OwnerQuery,db:DB=getDatabase()){
  return snapshot(db,async tx=>{
    const business=await getBusiness(owner,q.businessId,tx as DB),b=bounds(q,business.timezone);
    const rows=await tx.$queryRaw<Row[]>`${base(owner,q.businessId,b)} SELECT * FROM current_feedback ${filters(q)} ORDER BY "submittedAt" DESC,id DESC LIMIT 5001`;
    if(rows.length>5000)throw new RequestError(422,"EXPORT_RANGE_TOO_LARGE");
    return [["id","submitted_at","method","rating","text","current_transcript","customer_correction","sentiment","sentiment_source","review_status","complaint_status"],...rows.map(r=>[r.id,r.submittedAt.toISOString(),r.contentType,r.rating,r.writtenText,r.transcript,r.customerCorrection,r.sentiment,r.sentimentSource,r.reviewStatus,r.complaintStatus])].map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
  });
}
