import {createHash} from "node:crypto";
import {getDatabase,createDatabase} from "@/infrastructure/database/client";
import {RequestError} from "@/modules/business/http";
type DB=ReturnType<typeof createDatabase>;
export const quotaPolicies={
  publicConfig:{global:600,subject:200,seconds:60},
  publicSession:{global:300,subject:60,seconds:60},
  publicSubmit:{global:300,subject:12,seconds:60},
  audio:{global:60,subject:8,seconds:60},
  privacy:{global:120,subject:12,seconds:60},
  ownerRead:{global:1200,subject:180,seconds:60},
  ownerWrite:{global:300,subject:60,seconds:60}
} as const;
export type QuotaPolicy=keyof typeof quotaPolicies;
export function quotaKey(policy:QuotaPolicy,subject?:string){
  return policy+":"+(subject?createHash("sha256").update(subject).digest("hex"):"global");
}
export async function consume(key:string,limit:number,seconds:number,db:DB=getDatabase()){
  const result=await db.$queryRaw<{count:number}[]>`
    INSERT INTO request_quotas ("key","count","expires_at") VALUES (${key},1,clock_timestamp()+make_interval(secs=>${seconds}::int))
    ON CONFLICT ("key") DO UPDATE SET "count"=CASE WHEN request_quotas.expires_at<=clock_timestamp() THEN 1 ELSE request_quotas.count+1 END,
    "expires_at"=CASE WHEN request_quotas.expires_at<=clock_timestamp() THEN clock_timestamp()+make_interval(secs=>${seconds}::int) ELSE request_quotas.expires_at END
    WHERE request_quotas.expires_at<=clock_timestamp() OR request_quotas.count<${limit}
    RETURNING count`;
  if(!result.length)throw new RequestError(429,"RATE_LIMITED");
}
export async function throttle(policy:QuotaPolicy,subject?:string,db:DB=getDatabase()){
  const p=quotaPolicies[policy];
  await consume(quotaKey(policy),p.global,p.seconds,db);
  if(subject)await consume(quotaKey(policy,subject),p.subject,p.seconds,db);
}
