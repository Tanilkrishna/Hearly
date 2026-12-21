"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import { createAuthClient } from "better-auth/react";
import FeedbackLinks from "./feedback-links";
import { categories,languages,methods } from "@/modules/business/contracts";
const auth=createAuthClient();
type Business={id:string;name:string;category:string;defaultLanguage:string;timezone:string;locations:{name:string;address:string|null}[];settings:{enabledMethods:string[];collectionEnabled:boolean}};
const initial={name:"",category:"OTHER",defaultLanguage:"en",timezone:"Asia/Kolkata",locationName:"Main location",address:"",enabledMethods:["TEXT","RATING"],collectionEnabled:false};
export default function BusinessPage(){
  const router=useRouter();
  const [form,setForm]=useState(initial),[id,setId]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{fetch("/api/v1/business",{cache:"no-store"}).then(async response=>{if(response.status===401){router.push("/account");return;}if(!response.ok)throw Error();const {data}=await response.json() as {data:Business[]};const b=data[0];if(b){setId(b.id);setForm({name:b.name,category:b.category,defaultLanguage:b.defaultLanguage,timezone:b.timezone,locationName:b.locations[0]?.name??"",address:b.locations[0]?.address??"",enabledMethods:b.settings.enabledMethods,collectionEnabled:b.settings.collectionEnabled});}setLoading(false);}).catch(()=>{setMessage("Unable to load your business. Reload to retry.");});},[router]);
  function change(key:keyof typeof initial,value:string|string[]|boolean){setForm(previous=>({...previous,[key]:value}));}
  async function save(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");
    const {enabledMethods,collectionEnabled,...profile}=form;
    try{const response=await fetch("/api/v1/business"+(id?"/"+id:""),{method:id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...profile,address:profile.address||null,...(id?{enabledMethods,collectionEnabled}:{})})});if(!response.ok)throw Error();const {data}=await response.json();setId(data.id);setMessage("Business profile saved.");}catch{setMessage("Unable to save. Check your details and try again.");}finally{setBusy(false);}
  }
  async function signOut(){try{const result=await auth.signOut();if(result.error)throw Error();router.push("/account");}catch{setMessage("Unable to sign out. Try again.");}}
  return <main className="min-h-screen max-w-3xl mx-auto px-5 py-10"><header className="flex items-center justify-between mb-8"><span className="brand">hearly.</span><button className="text-link" onClick={signOut}>Sign out</button></header>
    {id&&<div className="mb-5"><Link className="primary" href="/business/inbox">Open feedback dashboard</Link></div>}<section className="surface"><h1 className="text-3xl font-semibold">{id?"Business settings":"Set up your business"}</h1>
      <p className="mt-2 text-slate-600 text-sm">Local test collection only. Do not collect real customer information.</p>
      {loading?<p className="mt-6" role="status">{message||"Loading…"}</p>:<form className="mt-6 space-y-5" onSubmit={save}>
        <label>Business name<input required maxLength={120} value={form.name} onChange={e=>change("name",e.target.value)}/></label>
        <div className="grid sm:grid-cols-2 gap-4"><label>Category<select value={form.category} onChange={e=>change("category",e.target.value)}>{categories.map(c=><option key={c} value={c}>{c.toLowerCase().replaceAll("_"," ")}</option>)}</select></label>
        <label>Preferred feedback language<select value={form.defaultLanguage} onChange={e=>change("defaultLanguage",e.target.value)}>{languages.map((l,i)=><option key={l} value={l}>{["English","Telugu","Hindi","Tamil","Kannada"][i]}</option>)}</select></label></div>
        <label>Timezone<input required value={form.timezone} onChange={e=>change("timezone",e.target.value)}/></label>
        <div className="border-t border-slate-200 pt-5"><h2 className="font-semibold mb-3">Location</h2><label>Location name<input required maxLength={120} value={form.locationName} onChange={e=>change("locationName",e.target.value)}/></label>
        <label className="mt-4">Address (optional)<input maxLength={300} value={form.address} onChange={e=>change("address",e.target.value)}/></label></div>
        {id&&<fieldset className="border-t border-slate-200 pt-5"><legend className="font-semibold">Preferred feedback methods</legend><div className="flex flex-wrap gap-4 mt-2">{methods.map(m=><label key={m} className="flex! items-center gap-2"><input type="checkbox" checked={form.enabledMethods.includes(m)} onChange={e=>change("enabledMethods",e.target.checked?[...form.enabledMethods,m]:form.enabledMethods.filter(v=>v!==m))}/>{m.toLowerCase()}</label>)}</div></fieldset>}
        {id&&<label className="flex! items-center gap-2"><input type="checkbox" checked={form.collectionEnabled} onChange={e=>change("collectionEnabled",e.target.checked)}/>Enable local test collection</label>}
        <button className="primary" disabled={busy}>{busy?"Saving…":id?"Save settings":"Create business"}</button>
        {message&&<p role="status">{message}</p>}
      </form>}
    </section>{id&&<FeedbackLinks businessId={id}/>}</main>;
}
