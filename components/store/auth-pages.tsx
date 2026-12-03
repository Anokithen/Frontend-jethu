"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmPasswordReset, requestPasswordReset, signIn, signUp } from "@/lib/auth";

export function AuthPage({ mode }: { mode: "login" | "signup" | "reset" }) {
  const router=useRouter();
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [phone,setPhone]=useState(""); const [password,setPassword]=useState(""); const [code,setCode]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false); const [sent,setSent]=useState(false);
  useEffect(()=>{setEmail(new URLSearchParams(window.location.search).get("email")||"");},[]);
  const title={login:"SIGN IN",signup:"CREATE ACCOUNT",reset:"RESET PASSWORD"}[mode];
  async function submit(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");try{
    if(mode==="signup"){const user=await signUp(name.trim(),email.trim().toLowerCase(),phone.trim(),password);localStorage.setItem("jf-customer",JSON.stringify(user));router.push(user.role==="admin"?"/admin/panel":"/");return;}
    if(mode==="login"){const user=await signIn(email.trim().toLowerCase(),password);localStorage.setItem("jf-customer",JSON.stringify(user));router.push(user.role==="admin"?"/admin/panel":"/");return;}
    if(!sent){await requestPasswordReset(email.trim().toLowerCase());setSent(true);setMessage("If an eligible account exists, a reset code has been sent. It expires in 5 minutes.");return;}
    await confirmPasswordReset(email.trim().toLowerCase(),code,password);setMessage("Password changed. You can now sign in.");router.push("/login");
  }catch(error){setMessage(error instanceof Error?error.message:"The account service is unavailable.");}finally{setBusy(false);}}
  return <main className="page-shell account-page auth-page"><section className="auth-intro"><Link className="auth-brand" href="/">JETHU <span>FASHION</span></Link><p className="eyebrow">JETHU FASHION · ACCOUNT</p><h1 id="auth-page-title">{title}</h1><p className="local-note">{mode==="reset"?"Request a one time code by email, then choose a new password.":"Your account details stay private and are used to manage your Jethu Fashion orders."}</p>
    </section><section className="auth-content" aria-labelledby="auth-page-title">
    <form className="account-form" aria-labelledby="auth-page-title" onSubmit={submit}>{mode==="signup"&&<><label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required maxLength={120}/></label><label>Mobile phone number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" required minLength={7} maxLength={20} placeholder="+94 7X XXX XXXX"/></label></>}
      <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required maxLength={254}/></label>
      {mode==="reset"&&sent&&<label>6 digit code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} minLength={6} maxLength={6} required/></label>}
      {(mode==="login"||mode==="signup"||(mode==="reset"&&sent))&&<label>{mode==="reset"?"New password":"Password"}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==="login"?"current-password":"new-password"} minLength={8} maxLength={256} required/></label>}
      <button className="button dark" disabled={busy}>{busy?"PLEASE WAIT…":mode==="reset"&&!sent?"SEND RESET CODE":mode==="reset"?"CHANGE PASSWORD":title}</button>
      {message&&<p role="status" className="admin-notice">{message}</p>}
      {mode==="reset"&&!sent&&null}
    </form>
    <p className="auth-switch">{mode==="login"?<><Link href="/signup">Create an account</Link> · <Link href="/forgot-password">Forgot password?</Link></>:mode==="signup"?<Link href="/login">Already have an account? Sign in</Link>:<Link href="/login">Back to sign in</Link>}</p>
    <p className="admin-access"><Link href="/">Back to home</Link></p>
    </section>
  </main>;
}
