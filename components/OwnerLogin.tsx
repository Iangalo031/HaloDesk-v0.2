'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import ProviderIcon from './ProviderIcon';
import {GoogleOwnerAction, GoogleOwnerMessage} from './GoogleOwnerAction';
import styles from './owner-login.module.css';
export default function OwnerLogin({googleEnabled = false, googleSetupPending=false, facebookEnabled=false, signupEnabled=false, googleStatus,googleReference}: {googleEnabled?: boolean; googleSetupPending?:boolean; facebookEnabled?:boolean; signupEnabled?:boolean; googleStatus?: string;googleReference?:string}){
 const router=useRouter(),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function login(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{const res=await fetch('/api/owner/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});const data=await res.json();if(!res.ok)throw new Error(data.error||'Sign in failed.');router.push(data.changePassword?'/owner/change-password':'/owner');router.refresh();}
  catch(e){setError(e instanceof Error?e.message:'Sign in failed.');}finally{setBusy(false);}
 }
 return <section className={`login-card ${styles.card}`}><Link href="/" className="brand center-brand"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></Link><div className="eyebrow">BUSINESS OWNER PORTAL</div><h1>{signupEnabled?'Your business, connected.':'Welcome back.'}</h1><p>{signupEnabled?'Sign in or create your account. Try your AI receptionist in one business workspace.':'Sign in to manage your business and AI receptionist. New accounts need a beta invitation.'}</p>
  <GoogleOwnerMessage status={googleStatus} reference={googleReference}/>
  {googleEnabled && <GoogleOwnerAction primary/>}
  {googleEnabled&&<p className={styles.hint}>Use your Gmail or Google Workspace account with Google sign-in.</p>}
  {googleSetupPending&&!googleStatus&&<p className={styles.pending} role="status">Google sign-in is being set up. You can use your existing owner login below.</p>}
  <details className={styles.alternatives} open={!googleEnabled||googleStatus==='link_required'}><summary>{googleEnabled?'Other sign-in options':'Use an existing owner login'}</summary>
  {facebookEnabled&&<form action="/api/auth/facebook/start" method="post" className="facebook-login-form"><input type="hidden" name="intent" value="login"/><button type="submit" className="btn btn-secondary"><ProviderIcon provider="facebook"/>Continue with Facebook</button><small>Choose the business accounts to connect after signing in.</small></form>}
  <form className={styles.passwordForm} onSubmit={login}><label htmlFor="owner-email">Email address</label><input id="owner-email" type="email" autoComplete="username" value={email} maxLength={254} required onChange={e=>setEmail(e.target.value)} placeholder="you@business.com"/>
   <label htmlFor="owner-password">Password</label><input id="owner-password" type="password" autoComplete="current-password" value={password} required onChange={e=>setPassword(e.target.value)} placeholder="Your password"/>
   <button className="btn" type="submit" disabled={busy}>{busy?'Signing in...':'Sign in with password'}</button>{error&&<p className="error-message" role="alert">{error}</p>}
  </form></details>
  <Link className="login-back" href="/">← Back to website</Link><Link className="login-back" href="/login">Platform admin login</Link>
 </section>;
}
