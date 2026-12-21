import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {submitSchema,sessionSchema} from "@/modules/feedback/contracts";
import {readBoundedAudio,MAX_UPLOAD_BYTES} from "@/modules/audio/validation";
describe("S1.4 voice contract",()=>{
  it("requires an asset for voice, forbids text with voice and asset with rating",()=>{
    const base={sessionId:randomUUID(),sessionToken:"A".repeat(43),submissionKey:randomUUID(),contentType:"VOICE",writtenText:null,rating:null,audioAssetId:randomUUID()};
    expect(submitSchema.safeParse(base).success).toBe(true);
    expect(submitSchema.safeParse({...base,audioAssetId:undefined}).success).toBe(false);
    expect(submitSchema.safeParse({...base,writtenText:"hidden"}).success).toBe(false);
    expect(submitSchema.safeParse({...base,contentType:"RATING",rating:5}).success).toBe(false);
  });
  it("requires affirmative consent for an audio notice",()=>{
    const base={publicToken:"A".repeat(43),noticeVersionId:randomUUID(),consent:true,language:"en"};
    expect(sessionSchema.safeParse({...base,audioConsent:{noticeVersionId:randomUUID(),consent:true}}).success).toBe(true);
    expect(sessionSchema.safeParse({...base,audioConsent:{noticeVersionId:randomUUID(),consent:false}}).success).toBe(false);
  });
  it("bounds raw upload without trusting Content-Length",async()=>{
    const oversized=new Request("http://localhost/upload",{method:"POST",body:new Uint8Array(MAX_UPLOAD_BYTES+1)});
    await expect(readBoundedAudio(oversized)).rejects.toThrow("AUDIO_TOO_LARGE");
    const valid=new Request("http://localhost/upload",{method:"POST",body:new Uint8Array([1,2,3])});
    expect((await readBoundedAudio(valid)).length).toBe(3);
  });
});
