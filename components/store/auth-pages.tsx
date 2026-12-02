"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmPasswordReset, resendVerification, requestPasswordReset, signIn, signUp, verifyEmail } from "@/lib/auth";

export function AuthPage({ mode }: { mode: "login" | "signup" | "verify" | "reset" }) {
  const router=useRouter();
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [code,setCode]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false); const [sent,setSent]=useState(false);
  useEffect(()=>{setEmail(new URLSearchParams(window.location.search).get("email")||"");},[]);
  const title={login:"SIGN IN",signup:"CREATE ACCOUNT",verify:"VERIFY YOUR EMAIL",reset:"RESET PASSWORD"}[mode];
  async function submit(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage("");try{
    if(mode==="signup"){await signUp(name.trim(),email.trim().toLowerCase(),password);router.push(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);return;}
    if(mode==="login"){const user=await signIn(email.trim().toLowerCase(),password);localStorage.setItem("jf-customer",JSON.stringify(user));router.push(user.role==="admin"?"/admin/products":"/account");return;}
    if(mode==="verify"){const user=await verifyEmail(email.trim().toLowerCase(),code);localStorage.setItem("jf-customer",JSON.stringify(user));router.push("/account");return;}
    if(!sent){await requestPasswordReset(email.trim().toLowerCase());setSent(true);setMessage("If an eligible account exists, a reset code has been sent. It expires in 5 minutes.");return;}
    await confirmPasswordReset(email.trim().toLowerCase(),code,password);setMessage("Password changed. You can now sign in.");router.push("/login");
  }catch(error){const text=error instanceof Error?error.message:"The account service is unavailable.";if(mode==="signup"&&text.toLowerCase().includes("verification email could not be sent")){router.push(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);return;}setMessage(text);}finally{setBusy(false);}}
  async function resend(){setBusy(true);try{await resendVerification(email.trim().toLowerCase());setMessage("If the account is awaiting verification, a new code has been sent.");}catch(error){setMessage(error instanceof Error?error.message:"Could not resend the code.");}finally{setBusy(false);}}
  return <main className="page-shell account-page auth-page"><p className="eyebrow">JETHU FASHION · ACCOUNT</p><h1>{title}</h1><p className="local-note">{mode==="verify"?"Enter the 6 digit code we sent to your email. It expires in 5 minutes.":mode==="reset"?"Request a one time code by email, then choose a new password.":"Your account details stay private and are used to manage your Jethu Fashion orders."}</p>
    <form className="account-form" onSubmit={submit}>{mode==="signup"&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required maxLength={120}/></label>}
      <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required maxLength={254}/></label>
      {(mode==="verify"||(mode==="reset"&&sent))&&<label>6 digit code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} minLength={6} maxLength={6} required/></label>}
      {(mode==="login"||mode==="signup"||(mode==="reset"&&sent))&&<label>{mode==="reset"?"New password":"Password"}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==="login"?"current-password":"new-password"} minLength={8} maxLength={256} required/></label>}
      <button className="button dark" disabled={busy}>{busy?"PLEASE WAIT…":mode==="reset"&&!sent?"SEND RESET CODE":mode==="reset"?"CHANGE PASSWORD":title}</button>
      {message&&<p role="status" className="admin-notice">{message}</p>}
      {mode==="verify"&&<button type="button" className="text-link auth-resend" disabled={busy} onClick={()=>void resend()}>RESEND CODE</button>}
      {mode==="reset"&&!sent&&null}
    </form>
    <p className="auth-switch">{mode==="login"?<><Link href="/signup">Create an account</Link> · <Link href="/verify-email">Verify email</Link> · <Link href="/forgot-password">Forgot password?</Link></>:mode==="signup"?<Link href="/login">Already have an account? Sign in</Link>:mode==="verify"?<Link href="/login">Back to sign in</Link>:<Link href="/login">Back to sign in</Link>}</p>
    <p className="admin-access"><Link href="/">Back to home</Link></p>
  </main>;
}
