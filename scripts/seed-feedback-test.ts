import {randomUUID} from "node:crypto";
import {isolatedTestDatabase} from "../src/config/env";
import {createDatabase} from "../src/infrastructure/database/client";
import {createBusiness,updateBusiness} from "../src/modules/business/service";
import {createLink} from "../src/modules/feedback/service";
const db=createDatabase(isolatedTestDatabase());
try{
  process.env.FEEDBACK_SANDBOX_ENABLED="true";process.env.BETTER_AUTH_URL="http://127.0.0.1:3100";
  const owner=await db.user.create({data:{name:"Synthetic browser owner",email:randomUUID()+"@example.test",emailVerified:true}});
  const profile={name:"Synthetic test salon",category:"SALON" as const,defaultLanguage:"en" as const,timezone:"Asia/Kolkata",locationName:"Test counter",address:null};
  const b=await createBusiness(owner.id,profile,db);await updateBusiness(owner.id,b.id,{...profile,collectionEnabled:true,enabledMethods:["TEXT","RATING","VOICE"]},db);
  const link=await createLink(owner.id,{businessId:b.id,label:"Browser fixture"},db);
  process.stdout.write(link.publicToken);
}finally{await db.$disconnect();}
