import {describe,it,expect} from "vitest";
import {analysisSchema,validateAnalysis,transcriptSchema} from "@/modules/ai/contracts";
import {createFixtureProvider} from "@/modules/ai/fixture-provider";
import {createOpenAiCandidate} from "@/modules/ai/openai-candidate";
import {fixtureWorkerEnabled} from "@/modules/ai/config";
const valid={sentiment:"NEGATIVE",summary:"Slow service",topics:[{code:"WAIT_TIME",sentiment:"NEGATIVE",evidence:"Slow"}],complaintDetected:true,complaintEvidence:"Slow",suggestedPriority:"NORMAL",suggestedAction:"Review feedback."};
describe("AI contracts and synthetic dispatch guard",()=>{
  it("rejects unsupported evidence and inconsistent complaints",()=>{
    expect(validateAnalysis(valid,"Slow service")).toEqual(valid);
    expect(()=>validateAnalysis({...valid,topics:[{...valid.topics[0],evidence:"not present"}]},"Slow service")).toThrow("INVALID_ANALYSIS");
    expect(analysisSchema.safeParse({...valid,complaintDetected:false}).success).toBe(false);
    expect(analysisSchema.safeParse({...valid,topics:[...valid.topics,...valid.topics]}).success).toBe(false);
  });
  it("requires explicit valid no-speech vs transcript status",()=>{
    expect(transcriptSchema.safeParse({text:"",language:"unknown",status:"NO_SPEECH"}).success).toBe(true);
    expect(transcriptSchema.safeParse({text:"",language:"te",status:"READY"}).success).toBe(false);
  });
  it("fixture classifies only literal evidence and never fabricates an unmapped audio transcript",async()=>{
    const p=createFixtureProvider(),signal=new AbortController().signal;
    expect((await p.analyze({text:"మంచి సేవ",languageHint:"te"},signal)).value.sentiment).toBe("POSITIVE");
    expect((await p.analyze({text:"Unrecognized words",languageHint:"te"},signal)).value.sentiment).toBe("UNKNOWN");
    await expect(p.transcribe({audio:new Uint8Array([1]),sha256:"unknown",languageHint:"te"},signal)).rejects.toThrow("FIXTURE_AUDIO_UNMAPPED");
  });
  it("only enables the fixture worker on local synthetic setup",()=>{
    const base={AI_PIPELINE_MODE:"fixture",FEEDBACK_SANDBOX_ENABLED:"true",BETTER_AUTH_URL:"http://127.0.0.1:3100",DATABASE_URL:"postgresql://x:x@localhost:5432/hearly_test"};
    expect(fixtureWorkerEnabled(base)).toBe(true);
    expect(fixtureWorkerEnabled({...base,AI_PIPELINE_MODE:"external"})).toBe(false);
    expect(fixtureWorkerEnabled({...base,DATABASE_URL:"postgresql://x:x@remote.test/hearly_test"})).toBe(false);
    expect(fixtureWorkerEnabled({...base,DATABASE_URL:"postgresql://x:x@localhost/hearly_prod"})).toBe(false);
  });
  it("candidate adapter builds transcription and structured analysis requests only through injected transport",async()=>{
    const calls:string[]=[];const p=createOpenAiCandidate(async(path,body)=>{
      calls.push(path);
      if(body instanceof FormData){expect(body.get("model")).toBe("gpt-transcribe");expect(body.get("file")).toBeInstanceOf(Blob);return {body:{text:"తెలుగు సేవ",languages:[{code:"te"}]}};}
      expect(body).toMatchObject({store:false,text:{format:{type:"json_schema",strict:true}}});
      return {body:{status:"completed",output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(valid)}]}]}};
    },"candidate-model",()=>1);
    const signal=new AbortController().signal;
    expect((await p.transcribe({audio:new Uint8Array([1]),sha256:"x",languageHint:"te"},signal)).value.language).toBe("te");
    expect((await p.analyze({text:"Slow service",languageHint:"en"},signal)).value.complaintDetected).toBe(true);
    expect(calls).toEqual(["/v1/audio/transcriptions","/v1/responses"]);expect(p.fixture).toBe(false);
  });
});
