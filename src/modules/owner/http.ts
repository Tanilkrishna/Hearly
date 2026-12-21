import {RequestError} from "@/modules/business/http";
import {querySchema,uuid} from "./contracts";
export function query(request:Request){
  const params=new URL(request.url).searchParams;
  const entries=Object.fromEntries(params);
  if(Object.keys(entries).length!==Array.from(params).length)throw new RequestError(400,"INVALID_QUERY");
  const parsed=querySchema.safeParse(entries);
  if(!parsed.success)throw new RequestError(400,"INVALID_QUERY");
  return parsed.data;
}
export async function resource(params:Promise<{id:string}>){
  const {id}=await params;
  if(!uuid.safeParse(id).success)throw new RequestError(404,"NOT_FOUND");
  return id;
}
