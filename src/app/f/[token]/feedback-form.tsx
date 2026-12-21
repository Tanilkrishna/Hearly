"use client";
import {useRef,useState} from "react";
import {languages} from "@/modules/business/contracts";
type PublicLink={businessName:string;locationName:string;defaultLanguage:string;methods:string[];notice:{id:string;locale:string;content:string;version:string}};
type Receipt={receiptId:string;privateCode:string;submittedAt:string};
type Session={sessionId:string;sessionToken:string;expiresAt:string};
type Payload={contentType:"TEXT"|"RATING";rating:number|null;writtenText:string|null};
async function post<T>(url:string,body:object):Promise<T>{const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error?.code??"UNAVAILABLE");return data.data;}
export default function FeedbackForm({link,token}:{link:PublicLink;token:string}){
  const [rating,setRating]=useState<number|null>(null),[text,setText]=useState(""),[consent,setConsent]=useState(false),[language,setLanguage]=useState(link.defaultLanguage),[busy,setBusy]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState<Receipt|null>(null),[locked,setLocked]=useState(false);
  const pending=useRef<{session:Session;submissionKey:string;payload:Payload}|null>(null);
  const hasText=link.methods.includes("TEXT"),hasRating=link.methods.includes("RATING");
  async function submit(event:React.FormEvent){
    event.preventDefault();if(busy||receipt)return;setBusy(true);setError("");
    try{
      if(!pending.current){const trimmed=text.trim();if(!consent||(!trimmed&&!rating))throw Error("MISSING_INPUT");
        const payload:Payload={contentType:trimmed?"TEXT":"RATING",rating:hasRating?rating:null,writtenText:hasText&&trimmed?trimmed:null};
        const session=await post<Session>("/api/v1/public/feedback-sessions",{publicToken:token,noticeVersionId:link.notice.id,consent:true,language});
        pending.current={session,submissionKey:crypto.randomUUID(),payload};setLocked(true);
      }
      const {session,submissionKey,payload}=pending.current;
      const result=await post<Receipt>("/api/v1/public/feedback",{sessionId:session.sessionId,sessionToken:session.sessionToken,submissionKey,...payload});
      setReceipt(result);
    }catch(error){const code=error instanceof Error?error.message:"UNAVAILABLE";setError(code==="MISSING_INPUT"?"Choose a rating or write feedback and accept the test notice.":code==="SESSION_UNAVAILABLE"||code==="LINK_UNAVAILABLE"?"This session or link is no longer available. Reopen the link to start again.":code==="METHOD_UNAVAILABLE"?"The business changed its feedback settings. Reopen this page.":"Unable to confirm submission. Retry to safely check the same submission.");}
    finally{setBusy(false);}
  }
  return <main className="min-h-screen px-4 py-8 flex items-start justify-center"><section className="surface w-full max-w-md">
    <span className="brand">hearly.</span><p className="mt-6 text-sm text-slate-600">{link.businessName} · {link.locationName}</p>
    {receipt?<><h1 className="text-3xl font-semibold mt-2">Thank you!</h1><p className="mt-3">Your test feedback was saved.</p><p className="mt-5 text-sm">Receipt</p><p className="font-mono text-sm break-all">{receipt.receiptId}</p><p className="mt-4 text-sm">Private receipt code (keep confidential; management tools are not available yet)</p><p className="font-mono text-sm break-all">{receipt.privateCode}</p><button className="primary mt-4" onClick={()=>{const blob=new Blob(["Hearly local test receipt\n"+receipt.receiptId+"\nPrivate code: "+receipt.privateCode],{type:"text/plain"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="hearly-receipt.txt";a.click();URL.revokeObjectURL(url);}}>Save receipt</button></>:<>
    <h1 className="mt-2 text-3xl font-semibold">How was your service?</h1>
    <p className="mt-2 text-sm text-slate-600">Local test only. No real customer information.</p>
    <form onSubmit={submit} className="mt-6 space-y-5">
      <fieldset disabled={busy||locked} className="space-y-5">
        {hasRating&&<fieldset><legend className="text-sm font-semibold mb-2">Rating{hasText?" (optional)":""}</legend><div className="grid grid-cols-5 gap-2">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+" out of 5"} aria-pressed={rating===n} className={"rounded-xl border py-3 font-semibold "+(rating===n?"bg-emerald-800 text-white border-emerald-800":"border-slate-300 bg-white")} onClick={()=>setRating(n)}>{n}</button>)}</div><div className="flex justify-between text-xs text-slate-600 mt-2"><span>Poor</span><span>Excellent</span></div></fieldset>}
        {hasText&&<label>Feedback {hasRating?"(optional)":""}<textarea className="mt-2 w-full border rounded-xl p-3 font-normal" maxLength={1000} rows={4} value={text} onChange={e=>setText(e.target.value)} placeholder="Tell us about your experience"/><small>{text.length}/1000</small></label>}
        <label>Feedback language<select value={language} onChange={e=>setLanguage(e.target.value)}>{languages.map((l,i)=><option key={l} value={l}>{["English","Telugu","Hindi","Tamil","Kannada"][i]}</option>)}</select></label>
        <div className="bg-slate-50 rounded-xl p-3 text-sm leading-relaxed"><p className="font-semibold">Test notice (English)</p><p className="mt-2">{link.notice.content}</p><label className="flex! gap-2 items-start mt-3"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/>I agree to save this synthetic feedback.</label></div>
      </fieldset>
      <button className="primary w-full" disabled={busy}>{busy?"Submitting…":locked?"Retry submission":"Send feedback"}</button>
      {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
    </form></>}
  </section></main>;
}
