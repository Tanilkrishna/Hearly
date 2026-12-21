"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import type {accessFeedback} from "@/modules/privacy/service";
type Review=Awaited<ReturnType<typeof accessFeedback>>;
async function post<T>(path:string,body:object){
 const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const result=await r.json();
 if(!r.ok)throw Error(result.error?.code??"UNAVAILABLE");return result.data as T;
}
export default function PrivacyPage(){
 const [receiptId,setReceiptId]=useState(""),[privateCode,setPrivateCode]=useState(""),[review,setReview]=useState<Review|null>(null),[correction,setCorrection]=useState(""),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[audio,setAudio]=useState<string|null>(null);
 const verified=useRef<{receiptId:string;privateCode:string}|null>(null),pending=useRef<{text:string;key:string}|null>(null);
 useEffect(()=>()=>{if(audio)URL.revokeObjectURL(audio);},[audio]);
 async function lookup(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage("");setReview(null);setAudio(null);setConfirm(false);verified.current=null;pending.current=null;
  try{const input={receiptId:receiptId.trim(),privateCode:privateCode.trim()};setReview(await post<Review>("/api/v1/public/privacy/access",input));verified.current=input;setPrivateCode("");}catch{setMessage("Receipt unavailable. Check both values or try again later.");}finally{setBusy(false);}
 }
 async function saveCorrection(){const v=verified.current;if(!v)return;setBusy(true);setMessage("");
  try{if(!pending.current||pending.current.text!==correction.trim())pending.current={text:correction.trim(),key:crypto.randomUUID()};
   await post("/api/v1/public/privacy/requests",{...v,action:"CORRECT",requestKey:pending.current.key,text:pending.current.text});
   setReview(await post<Review>("/api/v1/public/privacy/access",v));pending.current=null;setCorrection("");setMessage("Correction recorded. Your original review is preserved and the business can see the correction.");
  }catch{setMessage("Could not confirm the correction. Try again with the same text.");}finally{setBusy(false);}
 }
 async function remove(action:"DELETE"|"WITHDRAW"){const v=verified.current;if(!v||!confirm)return;setBusy(true);setMessage("");
   try{await post("/api/v1/public/privacy/requests",{...v,action,confirm:true});setReview(null);verified.current=null;pending.current=null;setAudio(null);setReceiptId("");setPrivateCode("");setCorrection("");setConfirm(false);setMessage("Completed: your feedback and related records were removed from the live local test database.");}
   catch{setMessage("Could not confirm removal. Retry with the same receipt.");}finally{setBusy(false);}
 }
 async function listen(){const v=verified.current;if(!v)return;setBusy(true);try{const r=await fetch("/api/v1/public/privacy/audio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(v),cache:"no-store"});if(!r.ok)throw Error();setAudio(URL.createObjectURL(await r.blob()));}catch{setMessage("Audio is unavailable or expired.");}finally{setBusy(false);}}
 return <main className="min-h-screen px-4 py-8 flex justify-center items-start"><section className="surface w-full max-w-xl">
 <Link href="/" className="brand">hearly.</Link><h1 className="text-3xl font-semibold mt-6">Manage your feedback</h1>
 <p className="text-sm text-slate-600 mt-2">Local synthetic test only. Use both values from your saved receipt. Keep the private code confidential; access expires after 30 days.</p>
 {!review?<form className="space-y-4 mt-6" onSubmit={lookup}><label>Receipt ID<input value={receiptId} onChange={e=>setReceiptId(e.target.value)} required maxLength={36} autoComplete="off"/></label><label>Private receipt code<input type="password" value={privateCode} onChange={e=>setPrivateCode(e.target.value)} required maxLength={43} autoComplete="off"/></label><button className="primary" disabled={busy}>Open my feedback</button></form>:<>
 <section className="mt-6 space-y-3"><h2 className="text-xl font-semibold">Your submitted feedback</h2><p>{review.contentType} · {review.rating?review.rating+"/5":"No rating"}</p>
 {review.writtenText&&<p className="owner-content">{review.writtenText}</p>}
 {review.transcription&&<p className="owner-content">{review.transcription.originalText||"No speech detected"}<small>Original transcription: {review.transcription.provider}</small></p>}
 {review.audio&&<>{audio?<audio className="w-full" controls src={audio}/>:<button className="secondary" disabled={busy} onClick={listen}>Load your recording</button>}</>}
 {review.corrections.map((c,i)=><p className="owner-content" key={i}>Correction: {c.text}</p>)}
 <label>Request a correction<textarea className="block w-full border rounded-xl p-3 mt-2" maxLength={1000} value={correction} onChange={e=>setCorrection(e.target.value)}/></label>
 <button className="secondary" disabled={busy||!correction.trim()} onClick={saveCorrection}>Record correction</button></section>
 <section className="border-t border-slate-200 mt-6 pt-5"><h2 className="text-xl font-semibold">Remove your feedback</h2><p className="mt-2 text-sm text-slate-600">Withdrawing consent or deleting feedback removes the review, recording, derived analysis and related live records. Previously downloaded copies or older backups are not covered by this local operation.</p>
 <label className="flex! gap-2 items-start mt-4"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>I confirm removal of this test feedback.</label><div className="flex flex-wrap gap-3 mt-4"><button className="secondary" disabled={!confirm||busy} onClick={()=>remove("WITHDRAW")}>Withdraw consent</button><button className="primary" disabled={!confirm||busy} onClick={()=>remove("DELETE")}>Delete feedback</button></div></section>
 <button className="text-link mt-5" onClick={()=>{setReview(null);verified.current=null;setAudio(null);setConfirm(false);setReceiptId("");setPrivateCode("");setCorrection("");setMessage("");}}>Close receipt</button></>}
 {message&&<p role="status" className="mt-4 text-sm">{message}</p>}
 </section></main>;
}
