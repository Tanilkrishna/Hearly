import {createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import {open,readFile,lstat,realpath,readdir,link,unlink} from "node:fs/promises";
import {isAbsolute,join,relative,resolve,sep} from "node:path";
import {z} from "zod";
import type {createDatabase} from "@/infrastructure/database/client";
type DB=ReturnType<typeof createDatabase>;
const intentSchema=z.object({version:z.literal(1),feedbackId:z.uuid(),businessId:z.uuid(),sessionId:z.uuid(),reason:z.enum(["DELETE","WITHDRAW","RETENTION"]),createdAt:z.iso.datetime()}).strict();
const entrySchema=z.object({intent:intentSchema,mac:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export type DeletionIntent=z.infer<typeof intentSchema>;
type Config={directory:string;key:string};
export function journalConfig(env:Record<string,string|undefined>=process.env):Config|null{
 const directory=env.HEARLY_DELETION_LEDGER_DIR,key=env.HEARLY_DELETION_LEDGER_KEY;
 if(!directory&&!key)return null;
 if(!directory||!key||!isAbsolute(directory)||!/^[a-f0-9]{64}$/i.test(key))throw Error("INVALID_DELETION_LEDGER_CONFIG");
 const rel=relative(resolve(process.cwd()),resolve(directory));
 if(!rel||(!rel.startsWith(".."+sep)&&rel!==".."&&!isAbsolute(rel)))throw Error("LEDGER_MUST_BE_OUTSIDE_REPOSITORY");
 return {directory:resolve(directory),key};
}
async function verifiedDirectory(config:Config){
 const stat=await lstat(config.directory);
 if(!stat.isDirectory()||stat.isSymbolicLink()||(process.platform!=="win32"&&(stat.mode&0o077)!==0)||await realpath(config.directory)!==config.directory)throw Error("UNSAFE_DELETION_LEDGER_DIRECTORY");
 return config.directory;
}
function canonical(intent:DeletionIntent){
 return JSON.stringify([intent.version,intent.feedbackId,intent.businessId,intent.sessionId,intent.reason,intent.createdAt]);
}
function mac(intent:DeletionIntent,key:string){return createHmac("sha256",Buffer.from(key,"hex")).update(canonical(intent)).digest("hex");}
async function readEntry(path:string,config:Config){
 const stat=await lstat(path);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4096||(process.platform!=="win32"&&(stat.mode&0o077)!==0))throw Error("INVALID_DELETION_LEDGER_ENTRY");
 const entry=entrySchema.parse(JSON.parse(await readFile(path,"utf8")));
 if(!timingSafeEqual(Buffer.from(entry.mac,"hex"),Buffer.from(mac(entry.intent,config.key),"hex")))throw Error("INVALID_DELETION_LEDGER_SIGNATURE");
 return entry.intent;
}
export async function readDeletionIntents(config=journalConfig()):Promise<DeletionIntent[]>{
 if(!config)return [];
 const directory=await verifiedDirectory(config),names=await readdir(directory);
 const files=names.filter(n=>n.endsWith(".json"));
 if(files.length>10000||names.some(n=>!n.endsWith(".json")&&!/^\.pending-[a-f0-9-]+$/.test(n)))throw Error("INVALID_DELETION_LEDGER_DIRECTORY");
 const entries:DeletionIntent[]=[];
 for(const name of files.sort()){
   const entry=await readEntry(join(directory,name),config);
   if(name!==entry.feedbackId+".json")throw Error("INVALID_DELETION_LEDGER_FILENAME");
   entries.push(entry);
 }
 return entries;
}
export async function recordDeletionIntent(resource:{id:string;businessId:string;sessionId:string},reason:DeletionIntent["reason"],config=journalConfig()){
 if(!config)return;
 const directory=await verifiedDirectory(config);
 const intent=intentSchema.parse({version:1,feedbackId:resource.id,businessId:resource.businessId,sessionId:resource.sessionId,reason,createdAt:new Date().toISOString()});
 const file=join(directory,intent.feedbackId+".json"),temp=join(directory,".pending-"+randomUUID());
 // A fully fsynced file is published atomically without overwriting existing intent.
 const handle=await open(temp,"wx",0o600);
 try{await handle.writeFile(JSON.stringify({intent,mac:mac(intent,config.key)}));await handle.sync();}finally{await handle.close();}
 try{
   try{await link(temp,file);}catch(e){
     if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e;
     const old=await readEntry(file,config);
     if(old.feedbackId!==intent.feedbackId||old.businessId!==intent.businessId||old.sessionId!==intent.sessionId)throw Error("DELETION_LEDGER_ID_CONFLICT");
   }
   // Require directory durability on the tested Linux platform. Unsupported hosts fail safely.
   const dir=await open(directory,"r");try{await dir.sync();}finally{await dir.close();}
 }finally{await unlink(temp).catch(()=>{});}
}
export async function assertJournalReconciled(db:DB,config=journalConfig()){
 if(!config)return {configured:false,entries:0};
 const intents=await readDeletionIntents(config);
 for(let i=0;i<intents.length;i+=100){
   const batch=intents.slice(i,i+100);
   const rows=await db.feedback.count({where:{id:{in:batch.map(e=>e.feedbackId)}}});
   const sessions=await db.feedbackSession.count({where:{id:{in:batch.map(e=>e.sessionId)}}});
   if(rows||sessions)throw Error("DELETION_REPLAY_REQUIRED");
 }
 return {configured:true,entries:intents.length};
}
