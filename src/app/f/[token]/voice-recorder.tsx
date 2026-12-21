"use client";
import {useEffect,useRef,useState} from "react";

type Props={allowed:boolean;disabled:boolean;maxSeconds:number;beforeRecord:()=>Promise<void>;onRecording:(blob:Blob|null)=>void;onBusy:(busy:boolean)=>void;blob:Blob|null};
const mimeCandidates=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4","audio/webm"];
export default function VoiceRecorder({allowed,disabled,maxSeconds,beforeRecord,onRecording,onBusy,blob}:Props){
  const [status,setStatus]=useState<"idle"|"requesting"|"recording">("idle"),[elapsed,setElapsed]=useState(0),[error,setError]=useState(""),[url,setUrl]=useState("");
  const rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),stopTimer=useRef<ReturnType<typeof setTimeout>|null>(null),active=useRef(false),mounted=useRef(true);
  function stopTimers(){if(timer.current)clearInterval(timer.current);if(stopTimer.current)clearTimeout(stopTimer.current);timer.current=null;stopTimer.current=null;}
  function release(){stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;}
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;active.current=false;stopTimers();if(rec.current?.state==="recording")rec.current.stop();release();};},[]);
  useEffect(()=>{if(!blob)return;const objectUrl=URL.createObjectURL(blob);
    // Set source asynchronously to avoid rendering revoked old URLs.
    const id=setTimeout(()=>setUrl(objectUrl),0);return()=>{clearTimeout(id);URL.revokeObjectURL(objectUrl);};
  },[blob]);
  function finish(){stopTimers();if(rec.current?.state==="recording")rec.current.stop();}
  async function start(){
    if(active.current||disabled||!allowed)return;
    active.current=true;onBusy(true);setStatus("requesting");setError("");setElapsed(0);
    try{
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")throw Error("UNSUPPORTED");
      const mimeType=mimeCandidates.find(m=>MediaRecorder.isTypeSupported(m));if(!mimeType)throw Error("UNSUPPORTED");
      await beforeRecord();
      if(!mounted.current)return;
      const acquired=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){acquired.getTracks().forEach(t=>t.stop());return;}
      stream.current=acquired;
      const recorder=new MediaRecorder(acquired,{mimeType,audioBitsPerSecond:64000});
      rec.current=recorder;const chunks:Blob[]=[];let size=0,invalid=false;
      recorder.ondataavailable=e=>{if(e.data.size){size+=e.data.size;if(size>5*1024*1024){invalid=true;finish();}else chunks.push(e.data);}};
      recorder.onerror=()=>{invalid=true;finish();release();if(mounted.current){setError("Recording failed. You can try again or use text/rating.");setStatus("idle");active.current=false;onBusy(false);}};
      recorder.onstop=()=>{stopTimers();release();rec.current=null;active.current=false;if(!mounted.current)return;setStatus("idle");onBusy(false);
        const result=new Blob(chunks,{type:recorder.mimeType||mimeType});
        if(invalid||!result.size){setError("Recording could not be saved. Please retry.");return;}onRecording(result);
      };
      recorder.start(250);setStatus("recording");const started=performance.now();
      timer.current=setInterval(()=>setElapsed(Math.min(maxSeconds,(performance.now()-started)/1000)),100);
      stopTimer.current=setTimeout(finish,Math.max(250,maxSeconds*1000-250));
    }catch(error){release();active.current=false;stopTimers();if(mounted.current){setStatus("idle");onBusy(false);setError(error instanceof Error&&error.message==="UNSUPPORTED"?"Recording unavailable on this browser. Try text or rating.":"Unable to start recording. Check microphone permissions or try another method.");}}
  }
  return <div className="rounded-2xl bg-white border border-emerald-100 p-4">
    <div className="flex items-center justify-between"><p className="font-semibold">Voice feedback</p><span className="text-xs text-slate-600">{maxSeconds}s max</span></div>
    <p className="text-sm text-slate-600 mt-1">Aim for a quick 5-second review.</p>
    {status==="recording"?<><p role="status" className="text-sm font-semibold text-red-700 mt-3">Recording · {elapsed.toFixed(1)}s</p><progress className="w-full mt-2 accent-emerald-700" max={maxSeconds} value={elapsed}/><button type="button" className="primary w-full mt-3" onClick={finish}>Stop recording</button></>:blob?<><audio className="w-full mt-3" controls src={url||undefined}/><button type="button" className="text-link mt-3" disabled={disabled} onClick={()=>{onRecording(null);setError("");setElapsed(0);}}>Discard recording</button></>:<button type="button" className="primary w-full mt-3" disabled={!allowed||disabled||status==="requesting"} onClick={start}>{status==="requesting"?"Requesting microphone…":"Record voice feedback"}</button>}
    {!allowed&&!blob&&<p className="text-xs text-slate-600 mt-2">Accept both test notices before recording.</p>}
    {error&&<p role="alert" className="text-sm text-red-800 mt-2">{error}</p>}
  </div>;
}
