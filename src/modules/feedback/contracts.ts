import {z} from "zod";
import {languages} from "@/modules/business/contracts";
export const tokenSchema=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const linkCreateSchema=z.object({businessId:z.uuid(),label:z.string().trim().min(1).max(80)}).strict();
export const linkDisableSchema=z.object({active:z.literal(false)}).strict();
export const sessionSchema=z.object({publicToken:tokenSchema,noticeVersionId:z.uuid(),consent:z.literal(true),audioConsent:z.object({noticeVersionId:z.uuid(),consent:z.literal(true)}).strict().optional(),language:z.enum(languages)}).strict();
export const submitSchema=z.object({sessionId:z.uuid(),sessionToken:tokenSchema,submissionKey:z.uuid(),contentType:z.enum(["TEXT","RATING","VOICE"]),audioAssetId:z.uuid().optional(),rating:z.number().int().min(1).max(5).nullable(),writtenText:z.string().trim().min(1).max(1000).nullable()}).strict().refine(v=>v.contentType==="VOICE"?v.writtenText===null&&Boolean(v.audioAssetId):!v.audioAssetId&&(v.contentType==="TEXT"?v.writtenText!==null:v.writtenText===null&&v.rating!==null),"Invalid content");
export type StartSession=z.infer<typeof sessionSchema>;
export type SubmitFeedback=z.infer<typeof submitSchema>;
