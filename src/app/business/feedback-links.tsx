"use client";
import {useEffect,useState} from "react";
type Link={id:string;publicToken:string;label:string;active:boolean};
export default function FeedbackLinks({businessId}:{businessId:string}){
  const [links,setLinks]=useState<Link[]>([]),[label,setLabel]=useState("Counter"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{fetch("/api/v1/feedback-links",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const {data}=await r.json();setLinks(data);}).catch(()=>setMessage("Unable to load links."));},[businessId]);
  async function create(event:React.FormEvent){event.preventDefault();setBusy(true);try{const response=await fetch("/api/v1/feedback-links",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessId,label})});if(!response.ok)throw Error();const {data}=await response.json();setLinks(old=>[data,...old]);setMessage("Feedback link created.");}catch{setMessage("Unable to create link.");}finally{setBusy(false);}}
  async function disable(id:string){setBusy(true);try{const response=await fetch("/api/v1/feedback-links/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({active:false})});if(!response.ok)throw Error();const {data}=await response.json();setLinks(old=>old.map(link=>link.id===id?data:link));setMessage("Link disabled.");}catch{setMessage("Unable to disable link.");}finally{setBusy(false);}}
  async function copy(token:string){try{await navigator.clipboard.writeText(new URL("/f/"+token,location.origin).href);setMessage("Link copied.");}catch{setMessage("Copy failed. Open the link and copy its address.");}}
  return <section className="surface mt-5"><h2 className="text-xl font-semibold">Feedback links</h2><p className="text-sm text-slate-600 mt-2">Create a QR for each collection point. Links work only while local test collection is enabled.</p>
    <form onSubmit={create} className="mt-4 flex flex-wrap items-end gap-3"><label className="flex-1">Link label<input required maxLength={80} value={label} onChange={e=>setLabel(e.target.value)}/></label><button className="primary" disabled={busy}>Create link</button></form>
    <ul className="mt-5 divide-y divide-slate-200">{links.map(link=><li key={link.id} className="py-4 flex flex-wrap gap-3 items-center"><div className="flex-1"><strong>{link.label}</strong><p className="text-xs text-slate-600">{link.active?"Active link":"Disabled"}</p></div>{link.active&&<><a className="text-link" href={"/f/"+link.publicToken} target="_blank" rel="noreferrer">Open</a><button type="button" className="text-link" onClick={()=>copy(link.publicToken)}>Copy</button><a className="text-link" href={"/api/v1/feedback-links/"+link.id+"/qr"} download>Download QR</a><button type="button" disabled={busy} className="text-link" onClick={()=>disable(link.id)}>Disable</button></>}</li>)}</ul>
    {message&&<p role="status" className="text-sm mt-2">{message}</p>}
  </section>;
}
