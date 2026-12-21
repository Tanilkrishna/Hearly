import {z} from "zod";
import {sentiments} from "@/modules/ai/contracts";
export const uuid=z.uuid();
export const reviewStatuses=["NEW","REVIEWED"] as const;
export const complaintStatuses=["NEW","ACKNOWLEDGED","IN_PROGRESS","RESOLVED","DISMISSED"] as const;
export const transitions:Record<string,readonly string[]>={NEW:["ACKNOWLEDGED","DISMISSED"],ACKNOWLEDGED:["IN_PROGRESS"],IN_PROGRESS:["RESOLVED"],RESOLVED:["IN_PROGRESS"],DISMISSED:["NEW"]};
const day=z.iso.date();
export const querySchema=z.object({
  businessId:uuid,from:day.optional(),to:day.optional(),q:z.string().trim().max(100).optional(),
  method:z.enum(["VOICE","TEXT","RATING"]).optional(),review:z.enum(reviewStatuses).optional(),
  sentiment:z.enum([...sentiments,"PENDING"]).optional(),complaint:z.enum(complaintStatuses).optional(),
  cursor:z.string().max(160).optional(),limit:z.coerce.number().int().min(1).max(50).default(20)
}).strict().refine(v=>!v.from||!v.to|| (v.from<=v.to&&(Date.parse(v.to)-Date.parse(v.from))/86400000<=365));
export type OwnerQuery=z.infer<typeof querySchema>;
export const reviewSchema=z.object({businessId:uuid,status:z.enum(reviewStatuses),expected:z.enum(reviewStatuses)}).strict();
export const complaintSchema=z.object({businessId:uuid,status:z.enum(complaintStatuses),expected:z.enum(complaintStatuses),note:z.string().trim().max(500).optional()}).strict();
export const correctionSchema=z.discriminatedUnion("kind",[
  z.object({businessId:uuid,kind:z.literal("TRANSCRIPT"),value:z.string().trim().min(1).max(8000),expectedVersion:z.string().regex(/^\d{1,19}$/)}).strict(),
  z.object({businessId:uuid,kind:z.literal("SENTIMENT"),value:z.enum(sentiments),expectedVersion:z.string().regex(/^\d{1,19}$/)}).strict()
]);
export function encodeCursor(row:{id:string;submittedAt:Date}){
  return Buffer.from(JSON.stringify([row.submittedAt.toISOString(),row.id])).toString("base64url");
}
export function decodeCursor(value:string){
  try{return z.tuple([z.iso.datetime(),uuid]).parse(JSON.parse(Buffer.from(value,"base64url").toString("utf8")));}catch{return null;}
}
export function csvCell(value:unknown){
  const string=String(value??"");
  // Prefix even formulas preceded by spaces/control characters, and quote every field.
  return '"'+(/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/u.test(string)?"'":"")+string.replaceAll('"','""')+'"';
}
