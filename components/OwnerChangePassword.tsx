'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export default function OwnerChangePassword(){
  const router=useRouter(),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');
    if(next!==confirm){setError('New passwords do not match.');return;}
    if(next.length<12||next.length>128){setError('Use 12–128 characters.');return;}
    setBusy(true);
    try{
      const res=await fetch('/api/owner/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:current,newPassword:next})});
      const data=await res.json();if(!res.ok)throw new Error(data.error||'Unable to save password.');
      router.push('/owner');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save password.');}finally{setBusy(false);}
  }
  async function logout(){await fetch('/api/owner/logout',{method:'POST'});router.push('/owner/login');router.refresh();}
  return <form className="login-card" onSubmit={submit}><div className="brand center-brand"><span className="brand-mark">✳</span> HaloDesk</div><div className="eyebrow">SECURE BUSINESS ACCESS</div><h1>Set your password.</h1><p>For your security, you must replace the temporary password before accessing your business data.</p>
    <label htmlFor="old-password">Current / temporary password</label><input id="old-password" type="password" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)}/>
    <label htmlFor="new-password">New password (12–128 characters)</label><input id="new-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={next} onChange={e=>setNext(e.target.value)}/>
    <label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirm} onChange={e=>setConfirm(e.target.value)}/>
    <button className="btn" disabled={busy} type="submit">{busy?'Saving...':'Save password and continue →'}</button>{error&&<p className="error-message" role="alert">{error}</p>}
    <button className="owner-logout-link" type="button" onClick={logout}>Sign out instead</button></form>;
}
