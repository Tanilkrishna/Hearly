import { describe,expect,it } from "vitest";
import { createBusinessSchema,updateBusinessSchema } from "@/modules/business/contracts";
import { readAuthConfig } from "@/modules/auth/config";
const profile={name:"Test salon",category:"SALON",defaultLanguage:"te",timezone:"Asia/Kolkata",locationName:"Main",address:null};
describe("S1.2 input boundaries",()=>{
  it("validates locale and timezone",()=>{expect(createBusinessSchema.safeParse(profile).success).toBe(true);expect(createBusinessSchema.safeParse({...profile,timezone:"invalid"}).success).toBe(false);});
  it("rejects caller supplied ownership and unexpected fields",()=>{expect(createBusinessSchema.safeParse({...profile,userId:"other"}).success).toBe(false);});
  it("requires implemented collection method and rejects duplicate methods",()=>{expect(updateBusinessSchema.safeParse({...profile,enabledMethods:["VOICE"],collectionEnabled:true}).success).toBe(false);expect(updateBusinessSchema.safeParse({...profile,enabledMethods:["TEXT","TEXT"],collectionEnabled:false}).success).toBe(false);});
  it("requires server secret and blocks insecure public origin",()=>{expect(()=>readAuthConfig({})).toThrow();expect(()=>readAuthConfig({BETTER_AUTH_SECRET:"a".repeat(40),BETTER_AUTH_URL:"http://example.com",SMTP_HOST:"localhost",SMTP_PORT:"1025",SMTP_FROM:"hearly@example.test"})).toThrow();});
});
