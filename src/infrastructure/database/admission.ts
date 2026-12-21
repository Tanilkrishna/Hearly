// Per-process FIFO admission protects the small PostgreSQL pool from a submission stampede.
// Database transactions still enforce all invariants across processes.
export class AdmissionBusy extends Error {constructor(){super("WRITE_ADMISSION_BUSY");}}
type Waiter={resolve:(release:()=>void)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>};
export class WriteAdmission {
  private active=0;
  private readonly waiting:Waiter[]=[];
  constructor(private readonly concurrency=1,private readonly maxQueued=64,private readonly waitMs=2500){
    if(!Number.isInteger(concurrency)||concurrency<1||!Number.isInteger(maxQueued)||maxQueued<0||waitMs<1)throw Error("INVALID_ADMISSION_LIMIT");
  }
  private release():()=>void{
    let released=false;
    return ()=>{
      if(released)return;released=true;
      const next=this.waiting.shift();
      if(next){clearTimeout(next.timer);next.resolve(this.release());}
      else this.active--;
    };
  }
  private acquire():Promise<()=>void>{
    if(this.active<this.concurrency){this.active++;return Promise.resolve(this.release());}
    if(this.waiting.length>=this.maxQueued)return Promise.reject(new AdmissionBusy());
    return new Promise((resolve,reject)=>{
      const waiter:Waiter={resolve,reject,timer:setTimeout(()=>{
        const index=this.waiting.indexOf(waiter);
        if(index>=0){this.waiting.splice(index,1);reject(new AdmissionBusy());}
      },this.waitMs)};
      this.waiting.push(waiter);
    });
  }
  async run<T>(fn:()=>Promise<T>):Promise<T>{
    const release=await this.acquire();
    try{return await fn();}finally{release();}
  }
}
const globalAdmission=globalThis as typeof globalThis & {hearlyWriteAdmission?:WriteAdmission};
export const feedbackWrites=globalAdmission.hearlyWriteAdmission??=new WriteAdmission();
