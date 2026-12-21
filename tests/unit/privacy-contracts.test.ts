import {expect,it} from "vitest";
import {randomUUID} from "node:crypto";
import {accessSchema,privacyRequestSchema} from "@/modules/privacy/contracts";
import {quotaKey,quotaPolicies} from "@/modules/security/quota";
import {parseBody} from "@/modules/business/http";
const receiptId=randomUUID(),privateCode="a".repeat(43);
it("requires receipt plus private code, explicit confirmation and strict correction input",()=>{
 expect(accessSchema.safeParse({receiptId}).success).toBe(false);
 expect(accessSchema.safeParse({receiptId,privateCode,businessId:randomUUID()}).success).toBe(false);
 expect(privacyRequestSchema.safeParse({receiptId,privateCode,action:"DELETE",confirm:false}).success).toBe(false);
 expect(privacyRequestSchema.safeParse({receiptId,privateCode,action:"WITHDRAW",confirm:true}).success).toBe(true);
 expect(privacyRequestSchema.safeParse({receiptId,privateCode,action:"CORRECT",requestKey:randomUUID(),text:" "}).success).toBe(false);
});
it("uses bounded hashed quota keys instead of plaintext capability identifiers",()=>{
 expect(quotaKey("privacy",privateCode)).not.toContain(privateCode);
 expect(quotaKey("privacy",privateCode)).toBe(quotaKey("privacy",privateCode));
 expect(quotaKey("privacy",privateCode)).not.toBe(quotaKey("audio",privateCode));
 expect(quotaPolicies.privacy.subject).toBeLessThan(quotaPolicies.privacy.global);
});
it("rejects invalid media type, oversized declared bodies and unexpected JSON fields",async()=>{
 const body=JSON.stringify({receiptId,privateCode});
 await expect(parseBody(new Request("http://localhost",{method:"POST",headers:{"Content-Type":"application/jsonx"},body}),accessSchema)).rejects.toThrow("INVALID_CONTENT_TYPE");
 await expect(parseBody(new Request("http://localhost",{method:"POST",headers:{"Content-Type":"application/json","Content-Length":"10000"},body}),accessSchema)).rejects.toThrow("BODY_TOO_LARGE");
 await expect(parseBody(new Request("http://localhost",{method:"POST",headers:{"Content-Type":"application/json"},body}),accessSchema,20)).rejects.toThrow("BODY_TOO_LARGE");
 expect(await parseBody(new Request("http://localhost",{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8"},body}),accessSchema)).toEqual({receiptId,privateCode});
});

import {databaseConflict,safeDatabaseCode} from "@/infrastructure/database/conflicts";
it("recognizes structured transaction conflicts without exposing sensitive exception messages",()=>{
 expect(databaseConflict({code:"P2034"})).toBe(true);
 expect(databaseConflict({meta:{driverAdapterError:{cause:{kind:"TransactionWriteConflict",originalCode:"40001"}}}})).toBe(true);
 expect(databaseConflict({message:"40001 private input"})).toBe(false);
 expect(safeDatabaseCode({message:"private review"})).toBe("UNAVAILABLE");
});
