import { afterAll,beforeAll,describe,expect,it,vi } from "vitest";
import { randomUUID } from "node:crypto";
import { GET as getBusinessRoute, PATCH as patchBusinessRoute } from "@/app/api/v1/business/[id]/route";
import { createDatabase, getDatabase } from "@/infrastructure/database/client";
import { isolatedTestDatabase } from "@/config/env";
import { handleAuthRequest } from "@/modules/auth/http";
import { createAuth,activeOwner } from "@/modules/auth/server";
import type { AuthEmail } from "@/infrastructure/email/smtp";
import { createBusiness,getBusiness,updateBusiness,listBusinesses } from "@/modules/business/service";
const origin="http://127.0.0.1:3100";
const messages:AuthEmail[]=[];
let db: ReturnType<typeof createDatabase>;
let auth: ReturnType<typeof createAuth>;
const password="Test-password-1234", newPassword="Changed-password-1234";
const profile={name:"Sample salon",category:"SALON" as const,defaultLanguage:"te" as const,timezone:"Asia/Kolkata",locationName:"Main",address:null};
const emails=[randomUUID()+"@example.test",randomUUID()+"@example.test"];
async function post(path:string,body:object,cookie?:string,customOrigin=origin){
  return handleAuthRequest(new Request(origin+"/api/auth/"+path,{method:"POST",headers:{"content-type":"application/json",origin:customOrigin,...(cookie?{cookie}:{})},body:JSON.stringify(body)}),auth,origin);
}
function cookieFrom(response:Response){return response.headers.getSetCookie().map(value=>value.split(";")[0]).join("; ");}
async function register(email:string){
  const r=await post("sign-up/email",{email,password,name:"Test owner",callbackURL:origin+"/account"});
  expect(r.status).toBe(200);
  const m=messages.find(m=>m.to===email&&m.purpose==="verify");
  expect(m).toBeDefined();
  const verify=await auth.handler(new Request(m!.url));
  expect([200,302,303]).toContain(verify.status);
  const user=await db.user.findUniqueOrThrow({where:{email}});
  expect(user.emailVerified).toBe(true);
  return user.id;
}
beforeAll(async()=>{
  const url=isolatedTestDatabase();
  db=createDatabase(url);
  for(const [key,value] of Object.entries({DATABASE_URL:url,BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:"local-test-secret-only-1234567890-abcdef",SMTP_HOST:"127.0.0.1",SMTP_FROM:"hearly@local.test",SMTP_PORT:"1025",SMTP_LOCAL_INSECURE:"true"}))vi.stubEnv(key,value);
  auth=createAuth(db,{BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:"local-test-secret-only-1234567890-abcdef",SMTP_HOST:"127.0.0.1",SMTP_FROM:"hearly@local.test",SMTP_PORT:1025,SMTP_LOCAL_INSECURE:"true"},async m=>{messages.push(m);});
  await db.rateLimit.deleteMany();
});
afterAll(async()=>{
  if(db){const users=await db.user.findMany({where:{email:{in:emails}},select:{id:true}});await db.business.deleteMany({where:{memberships:{some:{userId:{in:users.map(u=>u.id)}}}}});await db.user.deleteMany({where:{email:{in:emails}}});await db.$disconnect();await getDatabase().$disconnect();}vi.unstubAllEnvs();
});
describe("S1.2 real PostgreSQL auth and tenant boundary",()=>{
  it("verifies registration, denies unverified login, isolates tenants, resets and revokes sessions",async()=>{
    const email=emails[0];
    const signup=await post("sign-up/email",{email,password,name:"Test owner",callbackURL:origin+"/account"});
    expect(signup.status).toBe(200);
    expect(cookieFrom(signup)).not.toContain("session_token=");
    const denied=await post("sign-in/email",{email,password});
    expect(denied.status).toBe(403);
    const message=messages.find(m=>m.to===email&&m.purpose==="verify")!;
    expect(message).toBeDefined();
    const verification=await auth.handler(new Request(message.url));
    expect([200,302,303]).toContain(verification.status);
    expect(cookieFrom(verification)).not.toContain("session_token=");
    const user=await db.user.findUniqueOrThrow({where:{email}});
    expect(user.emailVerified).toBe(true);
    const login=await post("sign-in/email",{email,password});
    expect(login.status).toBe(200);
    const cookie=cookieFrom(login);expect(cookie).toContain("session_token=");
    expect(await activeOwner(new Headers({cookie}),auth,db)).toBe(user.id);
    const replay=await auth.handler(new Request(message.url));
    expect(cookieFrom(replay)).not.toContain("session_token=");
    const strangerId=await register(emails[1]);
    const strangerSession=await post("sign-in/email",{email:emails[1],password});
    const strangerCookie=cookieFrom(strangerSession);
    const creations=await Promise.allSettled([createBusiness(user.id,profile,db),createBusiness(user.id,profile,db)]);
    expect(creations.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    const [business]=await listBusinesses(user.id,db);expect(business.locations).toHaveLength(1);
    expect(business.settings?.collectionEnabled).toBe(false);
    const ctx={params:Promise.resolve({id:business.id})};
    const endpoint=origin+"/api/v1/business/"+business.id;
    expect((await getBusinessRoute(new Request(endpoint),ctx)).status).toBe(401);
    expect((await getBusinessRoute(new Request(endpoint,{headers:{cookie}}),ctx)).status).toBe(200);
    expect((await getBusinessRoute(new Request(endpoint,{headers:{cookie:strangerCookie}}),ctx)).status).toBe(404);
    expect((await patchBusinessRoute(new Request(endpoint,{method:"PATCH",headers:{cookie,origin:"https://other.example","content-type":"application/json"},body:JSON.stringify({...profile,enabledMethods:["TEXT"],collectionEnabled:false})}),ctx)).status).toBe(403);
    expect(await listBusinesses(strangerId,db)).toHaveLength(0);
    await expect(getBusiness(strangerId,business.id,db)).rejects.toThrow("NOT_FOUND");
    await expect(updateBusiness(strangerId,business.id,{...profile,name:"Wrong",enabledMethods:["TEXT"],collectionEnabled:false},db)).rejects.toThrow("NOT_FOUND");
    const edited=await updateBusiness(user.id,business.id,{...profile,name:"New name",enabledMethods:["VOICE"],collectionEnabled:false},db);
    expect(edited.name).toBe("New name");
    const invalidOrigin=await post("sign-out",{},cookie,"https://other.example");
    expect(invalidOrigin.status).toBe(403);
    await db.user.update({where:{id:user.id},data:{status:"DISABLED"}});
    expect(await activeOwner(new Headers({cookie}),auth,db)).toBeNull();
    await expect(getBusiness(user.id,business.id,db)).rejects.toThrow("NOT_FOUND");
    await db.user.update({where:{id:user.id},data:{status:"ACTIVE"}});
    expect((await post("request-password-reset",{email,redirectTo:origin+"/account"})).status).toBe(200);
    const reset=messages.find(m=>m.to===email&&m.purpose==="reset")!;
    expect(reset).toBeDefined();
    const link=await auth.handler(new Request(reset.url));
    const redirect=link.headers.get("location");expect(redirect).toBeTruthy();
    const token=new URL(redirect!,origin).searchParams.get("token");expect(token).toBeTruthy();
    expect((await post("reset-password",{token,newPassword})).status).toBe(200);
    expect(await activeOwner(new Headers({cookie}),auth,db)).toBeNull();
    expect((await post("reset-password",{token,newPassword})).status).not.toBe(200);
    await db.rateLimit.deleteMany(); // Isolated test database; separate recovery/login phase.
    const next=await post("sign-in/email",{email,password:newPassword});
    expect(next.status).toBe(200);
    const nextCookie=cookieFrom(next);
    expect((await post("sign-out",{},nextCookie)).status).toBe(200);
    expect(await activeOwner(new Headers({cookie:nextCookie}),auth,db)).toBeNull();
  },30000);
});
