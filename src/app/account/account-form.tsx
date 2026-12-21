"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createAuthClient } from "better-auth/react";
const auth=createAuthClient();
type Mode="login"|"register"|"forgot"|"reset"|"verify";
export default function AccountForm({initialToken,initialError}:{initialToken:string;initialError:boolean}) {
  const router=useRouter();
  const [mode,setMode]=useState<Mode>(initialToken?"reset":"login"),[name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[token,setToken]=useState(initialToken),[message,setMessage]=useState(initialError?"This link is invalid or expired. Request a new one.":""),[busy,setBusy]=useState(false);
  useEffect(()=>{if(initialToken)history.replaceState(null,"","/account");},[initialToken]);
  async function submit(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");
    try{
      if(mode==="register"){
        const result=await auth.signUp.email({name,email,password,callbackURL:"/account"});
        if(result.error)throw Error();setMessage("Check your email to verify your account. Then sign in.");
      }else if(mode==="login"){
        const result=await auth.signIn.email({email,password});if(result.error){setMessage("Sign-in unsuccessful. Check your credentials and verify your email.");return;}router.push("/business");
      }else if(mode==="forgot"){
        await auth.requestPasswordReset({email,redirectTo:location.origin+"/account"});setMessage("If an account exists, a reset link will be sent.");
      }else if(mode==="verify"){
        await auth.sendVerificationEmail({email,callbackURL:"/account"});setMessage("If verification is needed, check your email.");
      }else{
        const result=await auth.resetPassword({newPassword:password,token});if(result.error)throw Error();setMode("login");setPassword("");setToken("");setMessage("Password updated. Sign in again.");
      }
    }catch{setMessage("Unable to complete the request. Check the details or try again later.");}finally{setBusy(false);}
  }
  const titles={login:"Sign in",register:"Create your owner account",forgot:"Reset your password",reset:"Choose a new password",verify:"Resend verification email"};
  return <main className="min-h-screen px-5 py-12 flex justify-center items-start"><section className="surface w-full max-w-md">
    <Link href="/" className="brand">hearly.</Link><h1 className="mt-8 text-3xl font-semibold">{titles[mode]}</h1>
    <form className="mt-6 space-y-4" onSubmit={submit}>
      {mode==="register"&&<label>Name<input required maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label>}
      {mode!=="reset"&&<label>Email<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      {["login","register","reset"].includes(mode)&&<label>Password<input required type="password" autoComplete={mode==="login"?"current-password":"new-password"} minLength={mode==="login"?1:12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/>{mode!=="login"&&<small>At least 12 characters.</small>}</label>}
      <button className="primary w-full" disabled={busy}>{busy?"Please wait…":titles[mode]}</button>
      {message&&<p role="status" className="text-sm leading-relaxed">{message}</p>}
    </form>
    <div className="mt-7 flex gap-3 flex-wrap">{(["login","register","forgot","verify"] as const).filter(value=>value!==mode).map(value=><button key={value} className="text-link" onClick={()=>{setMode(value);setMessage("");setPassword("");}}>{titles[value]}</button>)}</div>
  </section></main>;
}
