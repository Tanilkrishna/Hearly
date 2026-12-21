"use client";
import {useEffect,useState,useCallback} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {createAuthClient} from "better-auth/react";
import {transitions,complaintStatuses,reviewStatuses} from "@/modules/owner/contracts";
import {sentiments} from "@/modules/ai/contracts";
import type {listFeedback,getFeedback,overview} from "@/modules/owner/service";
type Inbox=Awaited<ReturnType<typeof listFeedback>>;
type Detail=Awaited<ReturnType<typeof getFeedback>>;
type Metrics=Awaited<ReturnType<typeof overview>>;
type Business={id:string;name:string;timezone:string};
const auth=createAuthClient();
const initial={from:"",to:"",q:"",method:"",review:"",sentiment:"",complaint:""};
const pretty=(s:string|null)=>s?s.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()):"Not analyzed";
function ratio(n:number,d:number){return d?Math.round(n/d*100)+"%":"—";}
async function api<T>(path:string,init?:RequestInit){
  const r=await fetch(path,{cache:"no-store",...init});
  const body=await r.json();
  if(!r.ok)throw Error(body.error?.code??"UNAVAILABLE");
  return body.data as T;
}
function formatDate(date:Date|string,zone:string){return new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:zone}).format(new Date(date));}
function Select({label,value,onChange,options}:{label:string;value:string;onChange:(v:string)=>void;options:readonly string[]}){
  return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">All</option>{options.map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>;
}
export default function OwnerInbox(){
 const router=useRouter();
 const [business,setBusiness]=useState<Business|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [draft,setDraft]=useState(initial),[filters,setFilters]=useState(initial),[inbox,setInbox]=useState<Inbox|null>(null),[metrics,setMetrics]=useState<Metrics|null>(null),[selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<Detail|null>(null),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 const [transcript,setTranscript]=useState(""),[sentiment,setSentiment]=useState("UNKNOWN"),[note,setNote]=useState("");
 useEffect(()=>{let active=true;api<Business[]>("/api/v1/business").then(data=>{if(!active)return;if(!data[0]){router.replace("/business");return;}setBusiness(data[0]);}).catch(e=>{if(active){if(e.message==="UNAUTHENTICATED")router.replace("/account");else setError("Could not load your business.");}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[router]);
 const params=useCallback((rangeOnly=false,cursor?:string)=>{const p=new URLSearchParams({businessId:business?.id??""});for(const [k,v] of Object.entries(filters))if(v&&(!rangeOnly||k==="from"||k==="to"))p.set(k,v);if(cursor)p.set("cursor",cursor);return p.toString();},[business,filters]);
 useEffect(()=>{if(!business)return;const controller=new AbortController();const signal=controller.signal;
   Promise.all([api<Inbox>("/api/v1/feedback?"+params(),{signal}),api<Metrics>("/api/v1/analytics/overview?"+params(true),{signal})]).then(([i,m])=>{if(!signal.aborted){setInbox(i);setMetrics(m);}}).catch(e=>{if(!signal.aborted)setError(e.message==="INVALID_QUERY"||e.message==="INVALID_DATE_RANGE"?"Choose a valid range of at most 366 days.":"Unable to load feedback. Try again.");});
   return()=>controller.abort();
 },[business,params,refresh]);
 useEffect(()=>{if(!selected||!business)return;const controller=new AbortController();
  api<Detail>("/api/v1/feedback/"+selected+"?businessId="+business.id,{signal:controller.signal}).then(d=>{if(!controller.signal.aborted){setDetail(d);setTranscript(d.transcript??"");setSentiment(d.sentiment??"UNKNOWN");setNote("");}}).catch(()=>{if(!controller.signal.aborted)setError("Feedback is no longer available.");});
  return()=>controller.abort();
 },[selected,business,refresh]);
 function apply(event:React.FormEvent){event.preventDefault();setError("");setInbox(null);setMetrics(null);setDetail(null);setSelected(null);setFilters({...draft});}
 async function more(){if(!inbox?.nextCursor||busy)return;setBusy(true);const current=inbox;
   try{const next=await api<Inbox>("/api/v1/feedback?"+params(false,current.nextCursor??undefined));setInbox(old=>old===current?{...next,items:[...old.items,...next.items]}:old);}catch{setError("Could not load more feedback.");}finally{setBusy(false);}
 }
 async function action(path:string,method:string,body:object){setBusy(true);setError("");try{await api(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});setRefresh(r=>r+1);}catch(e){setError(e instanceof Error&&e.message==="STALE_UPDATE"?"This review changed. Refresh and retry.":"Unable to save this change.");}finally{setBusy(false);}}
 async function download(){setBusy(true);setError("");try{const r=await fetch("/api/v1/exports/feedback?"+params(),{cache:"no-store"});if(!r.ok)throw Error();const url=URL.createObjectURL(await r.blob());const a=document.createElement("a");a.href=url;a.download="hearly-feedback.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setError("Export unavailable. Try a smaller date range.");}finally{setBusy(false);}}
 const zone=business?.timezone??"Asia/Kolkata";
 return <main className="owner-shell">
  <aside className="owner-nav"><Link href="/business/inbox" className="brand">hearly.</Link><div className="owner-nav-links"><Link aria-current="page" href="/business/inbox">Overview & inbox</Link><Link href="/business">Settings & QR links</Link></div><button className="text-link" onClick={async()=>{try{await auth.signOut();router.push("/account");}catch{setError("Unable to sign out.");}}}>Sign out</button></aside>
  <div className="owner-main"><header className="owner-header"><div><p className="text-sm text-slate-600">{business?.name??"Business workspace"}</p><h1>Customer feedback</h1><p className="text-sm text-slate-600">Review your feedback and follow up on complaints.</p></div><button className="secondary" disabled={busy||!business} onClick={()=>{setError("");setRefresh(r=>r+1);}}>Refresh</button></header>
  <div className="owner-notice">Local test collection only. Synthetic AI results are labeled and are not real customer insights.</div>
  {error&&<p role="alert" className="owner-error">{error}</p>}
  {loading&&<p role="status">Loading workspace…</p>}
  {business&&<>
    <section aria-label="Feedback summary" className="owner-summary">
      <div className="owner-summary-top"><h2>Overview</h2><span className="text-xs text-slate-600">{metrics?metrics.range.from+" – "+metrics.range.to+" · "+zone:"Loading…"}</span></div>
      <div className="owner-metrics">{[
        ["Feedback",metrics?.total,"accepted reviews"],["Average rating",metrics?.averageRating?.toFixed(1)??"—",metrics?metrics.rated+" rated reviews":""],["Voice share",metrics?ratio(metrics.voice,metrics.total):"—","of accepted reviews"],["Open complaints",metrics?.open,metrics?metrics.unreviewed+" unread reviews":""]
      ].map(([label,value,sub])=><div className="owner-stat" key={label}><span>{label}</span><strong>{value??"—"}</strong><small>{sub}</small></div>)}</div>
      {metrics&&<div className="owner-charts"><section><h3>Sentiment</h3><div role="group" aria-label="Sentiment distribution" className="sentiment-bar">{[["positive",metrics.positive],["neutral",metrics.neutral],["mixed",metrics.mixed],["negative",metrics.negative]].map(([name,n])=><div key={name} className={"sentiment-"+name} style={{width:ratio(Number(n),metrics.known)==="—"?"0%":Number(n)/metrics.known*100+"%"}}/>)}</div>
        <div className="sentiment-labels">{[["Positive",metrics.positive],["Neutral",metrics.neutral],["Mixed",metrics.mixed],["Negative",metrics.negative]].map(([label,n])=><span key={label}>{label} <strong>{ratio(Number(n),metrics.known)}</strong></span>)}</div><small>Known sentiment: {metrics.known}/{metrics.total} · Synthetic: {metrics.fixture}</small></section>
        <section><h3>Collection & follow-up</h3><dl className="owner-dl"><div><dt>Session completion</dt><dd>{ratio(metrics.sessions.completed,metrics.sessions.eligible)} ({metrics.sessions.completed}/{metrics.sessions.eligible})</dd></div><div><dt>Complaint resolution</dt><dd>{ratio(metrics.resolved,metrics.complaints)} ({metrics.resolved}/{metrics.complaints})</dd></div><div><dt>Customer response rate</dt><dd>Unavailable</dd></div></dl></section>
        <section><h3>Feedback by day</h3>{metrics.trends.length?<div className="trend-bars">{metrics.trends.slice(-14).map(t=><div key={t.day} title={t.day+": "+t.count}><span style={{height:Math.max(8,t.count/Math.max(...metrics.trends.map(x=>x.count))*64)+"px"}}/><small>{t.day.slice(5)}</small><small>{t.count}</small></div>)}</div>:<p className="text-sm text-slate-600 mt-3">No feedback in this period.</p>}</section>
        <section><h3>Common topics</h3>{metrics.topics.length?<ul className="owner-dl">{metrics.topics.map(t=><li key={t.code}><span>{pretty(t.code)}</span><strong>{t.count}</strong></li>)}</ul>:<p className="text-sm text-slate-600 mt-3">No analyzed topics yet.</p>}</section></div>}
    </section>
    <section className="owner-inbox"><div className="owner-summary-top"><h2>Feedback inbox</h2><button className="secondary" onClick={download} disabled={busy}>Export CSV</button></div>
      <form className="owner-filters" onSubmit={apply}>
        <label className="owner-search">Search feedback<input type="search" maxLength={100} value={draft.q} onChange={e=>setDraft(d=>({...d,q:e.target.value}))} placeholder="Search review or link"/></label>
        <label>From<input type="date" value={draft.from} onChange={e=>setDraft(d=>({...d,from:e.target.value}))}/></label>
        <label>To<input type="date" value={draft.to} onChange={e=>setDraft(d=>({...d,to:e.target.value}))}/></label>
        <Select label="Method" value={draft.method} onChange={method=>setDraft(d=>({...d,method}))} options={["VOICE","TEXT","RATING"]}/>
        <Select label="Review status" value={draft.review} onChange={review=>setDraft(d=>({...d,review}))} options={reviewStatuses}/>
        <Select label="Sentiment" value={draft.sentiment} onChange={sentiment=>setDraft(d=>({...d,sentiment}))} options={[...sentiments,"PENDING"]}/>
        <Select label="Complaint" value={draft.complaint} onChange={complaint=>setDraft(d=>({...d,complaint}))} options={complaintStatuses}/>
        <button className="primary" disabled={busy}>Apply filters</button>
      </form>
      <small>Overview uses the date range; inbox and export also use the other filters. Blank dates use the last 30 days.</small>
      <div className="owner-workspace"><div role="group" className="owner-list" aria-label="Feedback list">
        {!inbox?<p role="status">Loading feedback…</p>:!inbox.items.length?<div className="owner-empty"><h3>No matching feedback</h3><p>Try a different date range or collect a test review using your QR link.</p><Link className="text-link" href="/business">Manage feedback links</Link></div>:inbox.items.map(row=><button key={row.id} className={"owner-row "+(selected===row.id?"selected":"")} aria-pressed={selected===row.id} onClick={()=>{if(selected!==row.id){setDetail(null);setSelected(row.id);if(window.matchMedia("(max-width:950px)").matches)document.getElementById("feedback-detail")?.scrollIntoView({block:"start"});}}}><div className="owner-row-top"><strong>{pretty(row.contentType)} feedback</strong><span>{row.rating?row.rating+"/5":"Not rated"}</span></div><p>{row.customerCorrection||row.writtenText||row.transcript||(row.contentType==="VOICE"?"Voice recording":"Rating only")}</p><div className="owner-row-meta"><span>{formatDate(row.submittedAt,zone)}</span><span className="owner-chip">{pretty(row.reviewStatus)}</span><span className="owner-chip">{pretty(row.sentiment)}</span>{row.sentimentSource==="synthetic-fixture"&&<span className="owner-chip">Synthetic</span>}{row.customerCorrection&&<span className="owner-chip">Customer correction</span>}{row.complaintStatus&&<span className="owner-chip">Complaint</span>}</div></button>)}
        {inbox?.nextCursor&&<button className="secondary mt-4" disabled={busy} onClick={more}>Load more</button>}
      </div><section id="feedback-detail" className="owner-detail" aria-label="Feedback detail">
        {!selected?<div className="owner-empty"><h3>Select a review</h3><p>Read the original feedback, listen to recordings and manage follow-up.</p></div>:!detail?<p role="status">Loading review…</p>:<>
          <div className="owner-summary-top"><h3>{pretty(detail.contentType)} feedback</h3><button className="text-link" onClick={()=>{setSelected(null);setDetail(null);}}>Close</button></div>
          <small>{formatDate(detail.submittedAt,zone)} · {detail.linkLabel}</small>
          <p className="mt-3 font-semibold">{detail.rating?detail.rating+" / 5 rating":"No rating"}</p>
          {detail.writtenText&&<p className="owner-content">{detail.writtenText}</p>}
          {detail.contentType==="VOICE"&&<><h4 className="font-semibold mt-4">Recording</h4>{detail.audioAvailable?<audio controls preload="none" className="w-full mt-2" src={"/api/v1/feedback/"+detail.id+"/audio?businessId="+business.id}/>:<p className="text-sm text-slate-600">Recording unavailable or expired.</p>}<h4 className="font-semibold mt-4">Transcript</h4><p className="owner-content">{detail.transcript|| (detail.transcriptStatus==="NO_SPEECH"?"No speech detected":"Transcript unavailable: "+pretty(detail.processingStatus))}</p>{detail.transcriptProvider&&<small>Original provider: {detail.transcriptProvider}</small>}{detail.correctionVersion!=="0"&&detail.originalTranscript!==detail.transcript&&<details><summary>Original transcript</summary><p className="owner-content">{detail.originalTranscript??"No original transcript"}</p></details>}
          <label className="mt-4">Correct transcript<textarea maxLength={8000} value={transcript} onChange={e=>setTranscript(e.target.value)}/></label><button className="secondary mt-2" disabled={busy||!transcript.trim()||detail.customerCorrections.length>0} onClick={()=>action("/api/v1/feedback/"+detail.id+"/corrections","POST",{businessId:business.id,kind:"TRANSCRIPT",value:transcript,expectedVersion:detail.correctionVersion})}>Save transcript correction</button><small>Original preserved; old analysis is excluded after correction.</small></>}
          {detail.customerCorrections.length>0&&<section className="owner-complaint"><h4 className="font-semibold">Customer corrections</h4><small>Original preserved. Existing analysis is suppressed until the correction workflow is reviewed.</small>{detail.customerCorrections.map((c,i)=><p key={i} className="owner-content">{c.text}<small>{formatDate(c.createdAt,zone)}</small></p>)}</section>}<h4 className="font-semibold mt-4">Sentiment & analysis</h4><p>{pretty(detail.sentiment)} {detail.sentimentSource&&<span className="owner-chip">{detail.sentimentSource}</span>}</p>{detail.summary&&<p className="owner-content">{detail.summary}</p>}{detail.topics.map(t=><p key={t.code} className="text-sm mt-1">{pretty(t.code)}: “{t.evidence}”</p>)}
          {detail.contentType!=="RATING"&&<><label className="mt-3">Correct sentiment<select value={sentiment} onChange={e=>setSentiment(e.target.value)}>{sentiments.map(s=><option value={s} key={s}>{pretty(s)}</option>)}</select></label><button className="secondary mt-2" disabled={busy||detail.customerCorrections.length>0} onClick={()=>action("/api/v1/feedback/"+detail.id+"/corrections","POST",{businessId:business.id,kind:"SENTIMENT",value:sentiment,expectedVersion:detail.correctionVersion})}>Save sentiment correction</button></>}
          <button className="primary mt-5" disabled={busy} onClick={()=>action("/api/v1/feedback/"+detail.id+"/review","PATCH",{businessId:business.id,expected:detail.reviewStatus,status:detail.reviewStatus==="NEW"?"REVIEWED":"NEW"})}>{detail.reviewStatus==="NEW"?"Mark reviewed":"Mark unread"}</button>
          {detail.complaintId&&<div className="owner-complaint"><h4 className="font-semibold">Complaint · {pretty(detail.complaintStatus)}</h4><small>Priority: {pretty(detail.priority)}</small><label className="mt-3">Follow-up note<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="flex flex-wrap gap-2 mt-2">{[...(transitions[detail.complaintStatus??""]??[]),...(note.trim()?[detail.complaintStatus!]:[])].map(status=><button key={status} className="secondary" disabled={busy} onClick={()=>action("/api/v1/complaints/"+detail.complaintId,"PATCH",{businessId:business.id,expected:detail.complaintStatus,status,note})}>{status===detail.complaintStatus?"Save note":pretty(status)}</button>)}</div></div>}
          {detail.actions.length>0&&<details className="mt-5"><summary className="font-semibold">Activity history</summary>{detail.actions.map((a,i)=><div key={i} className="owner-history"><small>{formatDate(a.createdAt,zone)}</small><p>{pretty(a.kind)}: {a.kind==="TRANSCRIPT"?"Correction saved":pretty(a.value)}</p>{a.note&&<p>{a.note}</p>}</div>)}</details>}
        </>}
      </section></div>
    </section>
  </>}
  </div></main>;
}
