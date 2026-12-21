// Prisma engine and driver-adapter versions surface transaction conflicts differently.
// Inspect only structured machine codes, never the exception message or SQL values.
export function databaseConflict(error:unknown,depth=0):boolean{
  if(depth>5||!error||typeof error!=="object")return false;
  const e=error as Record<string,unknown>;
  if(["P2034","P2002","40001","40P01"].includes(String(e.code))||["40001","40P01"].includes(String(e.originalCode))||e.kind==="TransactionWriteConflict")return true;
  return ["cause","meta","driverAdapterError","originalError"].some(k=>databaseConflict(e[k],depth+1));
}
export function safeDatabaseCode(error:unknown):string{
  if(databaseConflict(error))return "DB_TRANSACTION_CONFLICT";
  if(error&&typeof error==="object"&&"code" in error&&typeof error.code==="string"&&/^P\d{4}$/.test(error.code))return error.code;
  return "UNAVAILABLE";
}
export async function conflictBackoff(attempt:number){
  const base=Math.min(250,20*2**attempt);
  await new Promise<void>(resolve=>setTimeout(resolve,base+Math.floor(Math.random()*base)));
}
