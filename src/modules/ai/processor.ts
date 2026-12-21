import {createHash} from "node:crypto";
import {createDatabase,getDatabase} from "@/infrastructure/database/client";
import {sandboxCollectionEnabled} from "@/modules/feedback/config";
import {transcriptSchema,validateAnalysis,ProviderError,type AiProvider,type ProviderResult,type TranscriptionResult,type AnalysisResult} from "./contracts";
import {claimJob,verifyClaim,reserveUsage,failJob,finishLocked,type Claim} from "./queue";
import {PROVIDER_TIMEOUT_MS} from "./config";
type DB=ReturnType<typeof createDatabase>;
async function timed<T>(fn:(signal:AbortSignal)=>Promise<T>):Promise<T>{
  const controller=new AbortController();let timeout:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([fn(controller.signal),new Promise<never>((_,reject)=>{timeout=setTimeout(()=>{controller.abort();reject(new ProviderError("PROVIDER_TIMEOUT",true));},PROVIDER_TIMEOUT_MS);})]);}finally{if(timeout)clearTimeout(timeout);}
}
async function loadInput(db:DB,claim:Claim){
  return db.$transaction(async tx=>{
    if(!(await verifyClaim(tx,claim)))return null;
    const feedback=await tx.feedback.findUniqueOrThrow({where:{id:claim.feedbackId},select:{contentType:true,writtenText:true,selectedLanguage:true,
      audioAsset:{select:{state:true,bytes:true,sha256:true,durationMs:true,expiresAt:true}},transcriptions:{where:{generation:claim.generation,revision:1,status:"READY"},select:{id:true,originalText:true,language:true}}}});
    if(claim.type==="TRANSCRIBE_AUDIO"){
      const asset=feedback.audioAsset;
      if(feedback.contentType!=="VOICE"||!asset||asset.state!=="ATTACHED"||asset.expiresAt<=new Date()||createHash("sha256").update(asset.bytes).digest("hex")!==asset.sha256)throw new ProviderError("AUDIO_UNAVAILABLE",false);
      return {kind:"TRANSCRIBE_AUDIO" as const,bytes:asset.bytes,sha256:asset.sha256,durationMs:asset.durationMs,language:feedback.selectedLanguage};
    }
    if(claim.type==="ANALYZE_TEXT"){
      if(feedback.contentType==="TEXT"&&feedback.writtenText)return {kind:"ANALYZE_TEXT" as const,text:feedback.writtenText,language:feedback.selectedLanguage,transcriptId:null};
      const transcript=feedback.transcriptions[0];
      if(feedback.contentType==="VOICE"&&transcript)return {kind:"ANALYZE_TEXT" as const,text:transcript.originalText,language:transcript.language,transcriptId:transcript.id};
    }
    throw new ProviderError("INPUT_UNAVAILABLE",false);
  });
}
export async function completeTranscription(db:DB,claim:Claim,provider:AiProvider,result:ProviderResult<TranscriptionResult>){
  if(claim.type!=="TRANSCRIBE_AUDIO")throw new ProviderError("WRONG_JOB_TYPE",false);
  const parsed=transcriptSchema.safeParse(result.value);
  if(!parsed.success)throw new ProviderError("INVALID_TRANSCRIPTION",true);
  return db.$transaction(async tx=>{
    if(!(await verifyClaim(tx,claim)))return false;
    const v=parsed.data;
    await tx.transcription.create({data:{feedbackId:claim.feedbackId,businessId:claim.businessId,generation:claim.generation,provider:provider.name,model:provider.transcriptionModel,originalText:v.text,language:v.language,status:v.status}});
    if(v.status==="READY")await tx.processingJob.create({data:{businessId:claim.businessId,feedbackId:claim.feedbackId,generation:claim.generation,type:"ANALYZE_TEXT",idempotencyKey:"ANALYZE_TEXT:"+claim.feedbackId+":"+claim.generation}});
    await finishLocked(tx,claim,result);
    return true;
  });
}
export async function completeAnalysis(db:DB,claim:Claim,provider:AiProvider,source:{text:string;transcriptId:string|null},result:ProviderResult<AnalysisResult>){
  if(claim.type!=="ANALYZE_TEXT")throw new ProviderError("WRONG_JOB_TYPE",false);
  const v=validateAnalysis(result.value,source.text);
  return db.$transaction(async tx=>{
    if(!(await verifyClaim(tx,claim)))return false;
    const persisted=await tx.feedback.findUniqueOrThrow({where:{id:claim.feedbackId},select:{contentType:true,writtenText:true,transcriptions:{where:{generation:claim.generation,revision:1,status:"READY"},select:{id:true,originalText:true}}}});
    if(persisted.contentType==="TEXT"?source.transcriptId!==null||source.text!==persisted.writtenText:persisted.contentType!=="VOICE"||!persisted.transcriptions.some(t=>t.id===source.transcriptId&&t.originalText===source.text))throw new ProviderError("SOURCE_CHANGED",false);
    const {topics,...fields}=v;
    const row=await tx.feedbackAnalysis.create({data:{...fields,businessId:claim.businessId,feedbackId:claim.feedbackId,generation:claim.generation,sourceTranscriptId:source.transcriptId,provider:provider.name,model:provider.analysisModel,promptVersion:"hearly-v1",taxonomyVersion:"pilot-v1",topics:{create:topics}},select:{id:true}});
    if(v.complaintDetected)await tx.complaint.upsert({where:{feedbackId:claim.feedbackId},create:{businessId:claim.businessId,feedbackId:claim.feedbackId,sourceAnalysisId:row.id,priority:v.suggestedPriority??"NORMAL"},update:{}});
    await finishLocked(tx,claim,result);
    return true;
  });
}
export async function processOne(provider:AiProvider,db:DB=getDatabase()){
  // This implementation deliberately cannot dispatch to an external candidate, even if someone constructs it.
  if(!provider.fixture||!sandboxCollectionEnabled())throw new ProviderError("EXTERNAL_PROVIDER_FORBIDDEN",false);
  const claim=await claimJob(db);if(!claim)return "IDLE" as const;
  try{
    const input=await loadInput(db,claim);if(!input)return "STALE" as const;
    if(input.kind==="TRANSCRIBE_AUDIO"){
      if(!(await reserveUsage(db,claim,provider,"AUDIO_MS",input.durationMs)))return "STALE" as const;
      const result=await timed(signal=>provider.transcribe({audio:input.bytes,sha256:input.sha256,languageHint:input.language},signal));
      return await completeTranscription(db,claim,provider,result)?"PROCESSED" as const:"STALE" as const;
    }
    if(!(await reserveUsage(db,claim,provider,"TEXT_CHARS",input.text.length)))return "STALE" as const;
    const result=await timed(signal=>provider.analyze({text:input.text,languageHint:input.language},signal));
    return await completeAnalysis(db,claim,provider,{text:input.text,transcriptId:input.transcriptId},result)?"PROCESSED" as const:"STALE" as const;
  }catch(error){
    return await failJob(db,claim,error instanceof ProviderError?error:new ProviderError("PROCESSING_ERROR",true))?"RETRY_OR_FAILED" as const:"STALE" as const;
  }
}
