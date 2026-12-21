import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {sessionSchema,submitSchema} from "@/modules/feedback/contracts";
import {sandboxCollectionEnabled} from "@/modules/feedback/config";
const base={sessionId:randomUUID(),sessionToken:"A".repeat(43),submissionKey:randomUUID(),rating:5,writtenText:null,contentType:"RATING"};
describe("S1.3 input and environment gates",()=>{
  it("requires explicit consent and exact capability token",()=>{const input={publicToken:"A".repeat(43),noticeVersionId:randomUUID(),language:"en",consent:true};expect(sessionSchema.safeParse(input).success).toBe(true);expect(sessionSchema.safeParse({...input,consent:false}).success).toBe(false);expect(sessionSchema.safeParse({...input,publicToken:"guess"}).success).toBe(false);});
  it("accepts integer 1–5 rating only",()=>{expect(submitSchema.safeParse(base).success).toBe(true);for(const rating of [0,6,2.5,null])expect(submitSchema.safeParse({...base,rating}).success).toBe(false);expect(submitSchema.safeParse({...base,writtenText:"hidden"}).success).toBe(false);});
  it("requires bounded normalized nonempty text",()=>{expect(submitSchema.safeParse({...base,contentType:"TEXT",writtenText:"  Good  "}).data?.writtenText).toBe("Good");expect(submitSchema.safeParse({...base,contentType:"TEXT",writtenText:"  "}).success).toBe(false);expect(submitSchema.safeParse({...base,contentType:"TEXT",writtenText:"A".repeat(1001)}).success).toBe(false);});
  it("rejects untrusted tenant fields",()=>{expect(submitSchema.safeParse({...base,businessId:randomUUID()}).success).toBe(false);});
  it("requires explicit loopback test mode",()=>{expect(sandboxCollectionEnabled({})).toBe(false);expect(sandboxCollectionEnabled({FEEDBACK_SANDBOX_ENABLED:"true",BETTER_AUTH_URL:"https://hearly.example"})).toBe(false);expect(sandboxCollectionEnabled({FEEDBACK_SANDBOX_ENABLED:"true",BETTER_AUTH_URL:"http://127.0.0.1:3100"})).toBe(true);});
});
