import {z} from "zod";
export const sentiments=["POSITIVE","NEGATIVE","NEUTRAL","MIXED","UNKNOWN"] as const;
export const topicCodes=["SERVICE","WAIT_TIME","STAFF","PRICE","QUALITY","CLEANLINESS","OTHER"] as const;
const language=z.string().regex(/^(?:[a-z]{2,3}|unknown)$/);
export const transcriptSchema=z.object({text:z.string().trim().max(8000),language,status:z.enum(["READY","NO_SPEECH"])}).strict().refine(v=>v.status==="READY"?v.text.length>0:v.text===""&&v.language==="unknown");
export const analysisSchema=z.object({
  sentiment:z.enum(sentiments),summary:z.string().trim().min(1).max(500),
  topics:z.array(z.object({code:z.enum(topicCodes),sentiment:z.enum(sentiments),evidence:z.string().trim().min(1).max(300)}).strict()).max(7),
  complaintDetected:z.boolean(),complaintEvidence:z.string().trim().min(1).max(300).nullable(),
  suggestedPriority:z.enum(["NORMAL","HIGH"]).nullable(),suggestedAction:z.string().trim().min(1).max(300).nullable(),
}).strict().refine(v=>new Set(v.topics.map(t=>t.code)).size===v.topics.length&&
  (v.complaintDetected?v.complaintEvidence!==null&&v.suggestedPriority!==null:v.complaintEvidence===null&&v.suggestedPriority===null));
export type TranscriptionResult=z.infer<typeof transcriptSchema>;
export type AnalysisResult=z.infer<typeof analysisSchema>;
export class ProviderError extends Error {constructor(public code:string,public retryable:boolean){super(code);}}
export function validateAnalysis(value:unknown,source:string):AnalysisResult{
  const parsed=analysisSchema.safeParse(value);
  if(!parsed.success||parsed.data.topics.some(t=>!source.includes(t.evidence))||(parsed.data.complaintEvidence&&!source.includes(parsed.data.complaintEvidence)))throw new ProviderError("INVALID_ANALYSIS",true);
  return parsed.data;
}
export type ProviderResult<T>={value:T;requestId?:string;reportedCostMicros?:number};
export interface AiProvider {
  readonly name:string;
  readonly transcriptionModel:string;
  readonly analysisModel:string;
  readonly fixture:boolean;
  // A conservative upper bound in millionths of USD; never derive from unapproved pricing.
  estimateCostMicros(kind:"TRANSCRIBE_AUDIO"|"ANALYZE_TEXT",quantity:number):number;
  transcribe(input:{audio:Uint8Array;sha256:string;languageHint:string},signal:AbortSignal):Promise<ProviderResult<TranscriptionResult>>;
  analyze(input:{text:string;languageHint:string},signal:AbortSignal):Promise<ProviderResult<AnalysisResult>>;
}
