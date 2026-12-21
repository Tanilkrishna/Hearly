import type { CreateBusiness, UpdateBusiness } from "./contracts";
import { getDatabase, createDatabase } from "@/infrastructure/database/client";
import { sandboxCollectionEnabled } from "@/modules/feedback/config";
import { Prisma } from "@/generated/prisma/client";
type DB = ReturnType<typeof createDatabase>;
export class BusinessError extends Error {
  constructor(public code:"NOT_FOUND"|"ALREADY_EXISTS"|"FORBIDDEN") { super(code); }
}
const select = {id:true,name:true,category:true,defaultLanguage:true,timezone:true,
  locations:{where:{status:"ACTIVE"},select:{id:true,name:true,address:true}},
  settings:{select:{enabledMethods:true,collectionEnabled:true,maxAudioSeconds:true}}} satisfies Prisma.BusinessSelect;
function scoped(userId:string,id?:string) {
  return { ...(id?{id}:{}),status:"ACTIVE",memberships:{some:{userId,role:"OWNER",status:"ACTIVE",user:{status:"ACTIVE",emailVerified:true}}}};
}
export async function listBusinesses(userId:string,db:DB=getDatabase()) {
  return db.business.findMany({where:scoped(userId),select});
}
export async function getBusiness(userId:string,id:string,db:DB=getDatabase()) {
  const result=await db.business.findFirst({where:scoped(userId,id),select});
  if(!result)throw new BusinessError("NOT_FOUND");
  return result;
}
export async function createBusiness(userId:string,input:CreateBusiness,db:DB=getDatabase()) {
  try {
    return await db.$transaction(async tx=>{
      const user=await tx.user.findFirst({where:{id:userId,status:"ACTIVE",emailVerified:true},select:{id:true}});
      if(!user)throw new BusinessError("FORBIDDEN");
      const {locationName,address,...profile}=input;
      return tx.business.create({data:{...profile,memberships:{create:{userId}},locations:{create:{name:locationName,address}},settings:{create:{}}},select});
    },{isolationLevel:"Serializable"});
  } catch(error) {
    if(error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2034"].includes(error.code))throw new BusinessError("ALREADY_EXISTS");
    throw error;
  }
}
export async function updateBusiness(userId:string,id:string,input:UpdateBusiness,db:DB=getDatabase()) {
  if(input.collectionEnabled&&(!sandboxCollectionEnabled()||!input.enabledMethods.some(m=>m==="TEXT"||m==="RATING")))throw new BusinessError("FORBIDDEN");
  return db.$transaction(async tx=>{
    const {locationName,address,enabledMethods,collectionEnabled,...profile}=input;
    const updated=await tx.business.updateMany({where:scoped(userId,id),data:profile});
    if(updated.count!==1)throw new BusinessError("NOT_FOUND");
    const locations=await tx.businessLocation.updateMany({where:{businessId:id,status:"ACTIVE"},data:{name:locationName,address}});
    if(locations.count!==1)throw new Error("Active location invariant violated");
    await tx.businessSettings.update({where:{businessId:id},data:{enabledMethods,collectionEnabled}});
    return tx.business.findUniqueOrThrow({where:{id},select});
  },{isolationLevel:"Serializable"});
}
