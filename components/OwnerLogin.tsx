'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {GoogleOwnerAction, GoogleOwnerMessage} from './GoogleOwnerAction';
export default function OwnerLogin({googleEnabled = false, googleStatus}: {googleEnabled?: boolean; googleStatus?: string}){
 const router=useRouter(),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function login(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{const res=await fetch('/api/owner/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});const data=await res.json();if(!res.ok)throw new Error(data.error||'Sign in failed.');router.push(data.changePassword?'/owner/change-password':'/owner');router.refresh();}
  catch(e){setError(e instanceof Error?e.message:'Sign in failed.');}finally{setBusy(false);}
 }
 return <section className="login-card"><Link href="/" className="brand center-brand"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></Link><div className="eyebrow">BUSINESS OWNER PORTAL</div><h1>Welcome back.</h1><p>Sign in to manage your own business, receptionist and bookings.</p>
  <GoogleOwnerMessage status={googleStatus}/>
  {googleEnabled && <GoogleOwnerAction/>}
  <form action="/api/auth/facebook/start" method="post" className="facebook-login-form"><input type="hidden" name="intent" value="login"/><button type="submit" className="btn btn-secondary">Continue with Facebook</button><small>Use your verified Facebook identity to sign in or create your owner account. Page access is requested when you connect a Page.</small></form>
  <div className="facebook-login-divider">Or use your existing owner login</div>
  <form onSubmit={login}><label htmlFor="owner-email">Email address</label><input id="owner-email" type="email" autoComplete="username" value={email} maxLength={254} required onChange={e=>setEmail(e.target.value)} placeholder="you@business.com"/>
   <label htmlFor="owner-password">Password</label><input id="owner-password" type="password" autoComplete="current-password" value={password} required onChange={e=>setPassword(e.target.value)} placeholder="Your password"/>
   <button className="btn" type="submit" disabled={busy}>{busy?'Signing in...':'Sign in to my business →'}</button>{error&&<p className="error-message" role="alert">{error}</p>}
  </form>
  <Link className="login-back" href="/">← Back to website</Link><Link className="login-back" href="/login">Platform admin login</Link>
 </section>;
}
