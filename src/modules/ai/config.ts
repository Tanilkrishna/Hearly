import {sandboxCollectionEnabled} from "@/modules/feedback/config";
export const JOB_LEASE_SECONDS=60;
export const MAX_ATTEMPTS=3;
export const PROVIDER_TIMEOUT_MS=25000;
export const DAILY_LIMITS={attempts:100,audioMs:600000,textChars:250000,costMicros:0} as const;
export function fixtureWorkerEnabled(env:Record<string,string|undefined>=process.env){
  if(env.AI_PIPELINE_MODE!=="fixture"||!sandboxCollectionEnabled(env))return false;
  try{const url=new URL(env.DATABASE_URL??"");return ["localhost","127.0.0.1"].includes(url.hostname)&&/^hearly_(?:dev|test(?:_[a-z0-9_]+)?)$/.test(decodeURIComponent(url.pathname.slice(1)));}catch{return false;}
}
