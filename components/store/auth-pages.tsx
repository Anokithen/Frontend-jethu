"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { normalizeMobile, safeReturnPath } from "@/lib/store-data";
import { confirmPasswordReset, requestPasswordReset, signIn, signUp } from "@/lib/auth";

export function AuthPage({ mode, nextPath = "", initialEmail = "" }: { mode: "login" | "signup" | "reset"; nextPath?: string; initialEmail?: string }) {
  const router=useRouter();
  const [name,setName]=useState(""); const [email,setEmail]=useState(initialEmail); const [phone,setPhone]=useState(""); const [password,setPassword]=useState(""); const [code,setCode]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false); const [sent,setSent]=useState(false);
  const submitting = useRef(false);
  const returnPath = safeReturnPath(nextPath);
  const authLink = (path: string) => path + (returnPath ? "?next=" + encodeURIComponent(returnPath) : "");
  const title={login:"SIGN IN",signup:"CREATE ACCOUNT",reset:"RESET PASSWORD"}[mode];
  async function submit(event:React.FormEvent){event.preventDefault();if(submitting.current)return;submitting.current=true;setBusy(true);setMessage("");try{
    if(mode==="signup"){const mobile=normalizeMobile(phone);if(!mobile){setMessage("Enter a valid mobile phone number.");return;}const user=await signUp(name.trim(),email.trim().toLowerCase(),mobile,password);localStorage.setItem("jf-customer",JSON.stringify(user));router.replace(returnPath || (user.role==="admin"?"/admin/panel":"/"));return;}
    if(mode==="login"){const user=await signIn(email.trim().toLowerCase(),password);localStorage.setItem("jf-customer",JSON.stringify(user));router.replace(returnPath || (user.role==="admin"?"/admin/panel":"/"));return;}
    if(!sent){await requestPasswordReset(email.trim().toLowerCase());setSent(true);setMessage("If an eligible account exists, a reset code has been sent. It expires in 5 minutes.");return;}
    await confirmPasswordReset(email.trim().toLowerCase(),code,password);setMessage("Password changed. You can now sign in.");router.replace(authLink("/login"));
  }catch(error){setMessage(error instanceof Error?error.message:"The account service is unavailable.");}finally{submitting.current=false;setBusy(false);}}
  return <main className="page-shell account-page auth-page"><section className="auth-intro"><Link className="auth-brand" href="/">JETHU <span>FASHION</span></Link><p className="eyebrow">JETHU FASHION · ACCOUNT</p><h1 id="auth-page-title">{title}</h1><p className="local-note">{mode==="reset"?"Request a one time code by email, then choose a new password.":"Your account details stay private and are used to manage your Jethu Fashion orders."}</p>
    </section><section className="auth-content" aria-labelledby="auth-page-title">
    <form className="account-form" aria-labelledby="auth-page-title" onSubmit={submit}>{mode==="signup"&&<><label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required maxLength={120}/></label><label>Mobile phone number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" required minLength={7} maxLength={20} placeholder="+94 7X XXX XXXX"/></label></>}
      <label>Email address<input type="email" value={email} readOnly={mode === "reset" && sent} onChange={e=>setEmail(e.target.value)} autoComplete="email" required maxLength={254}/></label>
      {mode==="reset"&&sent&&<label>6 digit code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} minLength={6} maxLength={6} required/></label>}
      {(mode==="login"||mode==="signup"||(mode==="reset"&&sent))&&<label>{mode==="reset"?"New password":"Password"}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==="login"?"current-password":"new-password"} minLength={8} maxLength={256} required/></label>}
      <button className="button dark" disabled={busy}>{busy?"PLEASE WAIT…":mode==="reset"&&!sent?"SEND RESET CODE":mode==="reset"?"CHANGE PASSWORD":title}</button>
      {message&&<p role="status" className="admin-notice">{message}</p>}
      {mode==="reset"&&sent&&<button type="button" className="button outline" disabled={busy} onClick={()=>{setSent(false);setCode("");setMessage("");}}>USE ANOTHER EMAIL OR RESEND CODE</button>}
    </form>
    <p className="auth-switch">{mode==="login"?<><Link href={authLink("/signup")}>Create an account</Link> · <Link href={authLink("/forgot-password")}>Forgot password?</Link></>:mode==="signup"?<Link href={authLink("/login")}>Already have an account? Sign in</Link>:<Link href={authLink("/login")}>Back to sign in</Link>}</p>
    <p className="admin-access"><Link href="/">Back to home</Link></p>
    </section>
  </main>;
}
