import {z} from "zod";
import {tokenSchema} from "@/modules/feedback/contracts";
const receiptFields={receiptId:z.uuid(),privateCode:tokenSchema};
export const accessSchema=z.object(receiptFields).strict();
export const privacyRequestSchema=z.discriminatedUnion("action",[
  z.object({...receiptFields,action:z.literal("CORRECT"),requestKey:z.uuid(),text:z.string().trim().min(1).max(1000)}).strict(),
  z.object({...receiptFields,action:z.enum(["DELETE","WITHDRAW"]),confirm:z.literal(true)}).strict()
]);
export type AccessInput=z.infer<typeof accessSchema>;
export type PrivacyRequest=z.infer<typeof privacyRequestSchema>;
