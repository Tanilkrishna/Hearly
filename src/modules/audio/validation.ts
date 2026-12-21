import {spawn} from "node:child_process";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {RequestError} from "@/modules/business/http";

export const MAX_UPLOAD_BYTES=5*1024*1024;
const formats:Record<string,{demuxer:string;codecs:string[]}> = {
  "audio/webm":{demuxer:"matroska",codecs:["opus","vorbis"]},
  "audio/ogg":{demuxer:"ogg",codecs:["opus","vorbis"]},
  "audio/mp4":{demuxer:"mov",codecs:["aac","opus"]},
  "audio/wav":{demuxer:"wav",codecs:["pcm_s16le","pcm_s24le","pcm_f32le","pcm_u8"]},
};
let inFlight=0;
function run(binary:string,args:string[],limit:number,timeoutMs=8000):Promise<Buffer>{
  return new Promise((resolve,reject)=>{
    const proc=spawn(binary,args,{stdio:["ignore","pipe","pipe"],env:{PATH:process.env.PATH??"/usr/bin:/bin",LANG:"C",NODE_ENV:"production"},windowsHide:true});
    const chunks:Buffer[]=[];let bytes=0,stderr=0,failed=false;
    function fail(code:string,status=422){if(failed)return;failed=true;proc.kill("SIGKILL");reject(new RequestError(status,code));}
    const timer=setTimeout(()=>fail("AUDIO_VALIDATION_TIMEOUT",422),timeoutMs);
    proc.stdout.on("data",(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>limit){fail("AUDIO_TOO_LONG");return;}chunks.push(chunk);});
    proc.stderr.on("data",(chunk:Buffer)=>{stderr+=chunk.length;if(stderr>65536)fail("INVALID_AUDIO");});
    proc.on("error",()=>{clearTimeout(timer);fail("AUDIO_VALIDATOR_UNAVAILABLE",503);});
    proc.on("close",code=>{clearTimeout(timer);if(failed)return;if(code!==0){fail("INVALID_AUDIO");return;}resolve(Buffer.concat(chunks));});
  });
}
function wav(pcm:Buffer){
  const header=Buffer.alloc(44);
  header.write("RIFF");header.writeUInt32LE(36+pcm.length,4);header.write("WAVEfmt ",8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(16000,24);header.writeUInt32LE(32000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write("data",36);header.writeUInt32LE(pcm.length,40);return Buffer.concat([header,pcm]);
}
export async function validateAudio(input:Uint8Array,mimeHeader:string,maxSeconds=30){
  const sourceMime=mimeHeader.split(";")[0].trim().toLowerCase(),format=formats[sourceMime];
  if(!format)throw new RequestError(415,"UNSUPPORTED_AUDIO");
  if(!input.length||input.length>MAX_UPLOAD_BYTES)throw new RequestError(input.length?413:422,"INVALID_AUDIO_SIZE");
  if(!Number.isInteger(maxSeconds)||maxSeconds<1||maxSeconds>30)throw new RequestError(503,"INVALID_AUDIO_LIMIT");
  if(inFlight>=2)throw new RequestError(429,"AUDIO_VALIDATOR_BUSY");
  inFlight++;let dir:string|undefined;
  try{
    dir=await mkdtemp(join(tmpdir(),"hearly-audio-"));const path=join(dir,"input");await writeFile(path,input,{mode:0o600});
    const common=["-v","error","-max_alloc","67108864","-protocol_whitelist","file,pipe","-f",format.demuxer,...(format.demuxer==="mov"?["-enable_drefs","0"]:[])];
    const probe=JSON.parse((await run("ffprobe",[...common,"-show_entries","stream=codec_name,codec_type,channels,sample_rate:format=format_name","-of","json",path],65536)).toString()) as {streams?:{codec_type:string;codec_name:string;channels:number;sample_rate:string}[]};
    const stream=probe.streams?.[0];
    if(probe.streams?.length!==1||!stream||stream.codec_type!=="audio"||!format.codecs.includes(stream.codec_name)||stream.channels<1||stream.channels>2||Number(stream.sample_rate)<8000||Number(stream.sample_rate)>96000)throw new RequestError(422,"INVALID_AUDIO_STREAM");
    // Decode at most max+1 seconds, rejecting over-limit output rather than truncating and accepting it.
    const pcm=await run("ffmpeg",["-nostdin","-xerror",...common,"-threads","1","-i",path,"-map","0:a:0","-vn","-sn","-dn","-t",String(maxSeconds+1),"-ac","1","-ar","16000","-c:a","pcm_s16le","-f","s16le","pipe:1"],maxSeconds*32000);
    if(pcm.length<8000||pcm.length%2!==0)throw new RequestError(422,"AUDIO_TOO_SHORT");
    const durationMs=Math.ceil(pcm.length/32);
    const bytes=wav(pcm);
    return {bytes:new Uint8Array(bytes),sourceMime,mime:"audio/wav",codec:"pcm_s16le",durationMs,sizeBytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  }catch(error){if(error instanceof RequestError)throw error;throw new RequestError(422,"INVALID_AUDIO");}
  finally{try{if(dir)await rm(dir,{recursive:true,force:true});}finally{inFlight--;}}
}
export async function readBoundedAudio(request:Request){
  const expected=request.headers.get("content-length");
  if(expected&&(!/^\d+$/.test(expected)||Number(expected)>MAX_UPLOAD_BYTES))throw new RequestError(413,"AUDIO_TOO_LARGE");
  const reader=request.body?.getReader();if(!reader)throw new RequestError(400,"INVALID_BODY");
  let size=0,timedOut=false;const parts:Uint8Array[]=[];
  const timer=setTimeout(()=>{timedOut=true;void reader.cancel().catch(()=>{});},10000);
  try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_UPLOAD_BYTES){await reader.cancel();throw new RequestError(413,"AUDIO_TOO_LARGE");}parts.push(part.value);}
    if(timedOut)throw new RequestError(408,"UPLOAD_TIMEOUT");return Buffer.concat(parts,size);
  }finally{clearTimeout(timer);reader.releaseLock();}
}
