import {ProviderError,type AiProvider,type TranscriptionResult,type AnalysisResult} from "./contracts";
const negative=["bad","terrible","rude","slow","complaint","dirty","చెడ్డ","ఆలస్యం","ఫిర్యాదు"];
const positive=["good","great","excellent","friendly","బాగుంది","మంచి","అద్భుతం"];
const topicTerms={SERVICE:["service","సేవ"],WAIT_TIME:["wait","slow","ఆలస్యం"],STAFF:["staff","rude","సిబ్బంది"],PRICE:["price","cost","ధర"],QUALITY:["quality","నాణ్యత"],CLEANLINESS:["dirty","clean","శుభ్రం"]} as const;
function find(source:string,terms:readonly string[]){
  // Literal substring rules are deliberately only fixture logic, not verified language understanding.
  const lower=source.toLowerCase();for(const term of terms){const i=lower.indexOf(term);if(i>=0)return source.slice(i,i+term.length);}return null;
}
export function createFixtureProvider(transcripts:ReadonlyMap<string,TranscriptionResult>=new Map()):AiProvider{
  return {name:"synthetic-fixture",transcriptionModel:"fixture-stt-v1",analysisModel:"fixture-rules-v1",fixture:true,estimateCostMicros:()=>0,
    async transcribe(input){const result=transcripts.get(input.sha256);if(!result)throw new ProviderError("FIXTURE_AUDIO_UNMAPPED",false);return {value:result,reportedCostMicros:0};},
    async analyze({text}){
      const bad=find(text,negative),good=find(text,positive);
      const sentiment:AnalysisResult["sentiment"]=bad&&good?"MIXED":bad?"NEGATIVE":good?"POSITIVE":"UNKNOWN";
      const topics:AnalysisResult["topics"]=[];for(const [code,terms] of Object.entries(topicTerms)){const evidence=find(text,terms);if(evidence)topics.push({code:code as AnalysisResult["topics"][number]["code"],sentiment:"UNKNOWN",evidence});}
      return {value:{sentiment,summary:text.slice(0,500),topics,complaintDetected:Boolean(bad),complaintEvidence:bad,suggestedPriority:bad?"NORMAL":null,suggestedAction:bad?"Review the original feedback and follow up.":null},reportedCostMicros:0};
    },
  };
}
