import {expect,it} from "vitest";
import {WriteAdmission} from "@/infrastructure/database/admission";
it("serializes FIFO work and releases the slot after an exception",async()=>{
 const admission=new WriteAdmission(1,3,1000),order:number[]=[];
 const tasks=Array.from({length:4},(_,i)=>admission.run(async()=>{order.push(i);if(i===1)throw Error("test");return i;}));
 const results=await Promise.allSettled(tasks);
 expect(order).toEqual([0,1,2,3]);expect(results.map(r=>r.status)).toEqual(["fulfilled","rejected","fulfilled","fulfilled"]);
});
it("bounds queue and times out a waiter without poisoning later work",async()=>{
 const admission=new WriteAdmission(1,1,20);
 let release!:()=>void;
 const first=admission.run(()=>new Promise<void>(resolve=>{release=resolve;}));
 const second=admission.run(async()=>1);
 await expect(admission.run(async()=>2)).rejects.toThrow("WRITE_ADMISSION_BUSY");
 await expect(second).rejects.toThrow("WRITE_ADMISSION_BUSY");
 release();await first;
 expect(await admission.run(async()=>3)).toBe(3);
});
