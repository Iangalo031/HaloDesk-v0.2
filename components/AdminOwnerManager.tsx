'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
type LinkedOwner={id:string;email:string|null;display_name:string;force_password_change:boolean;active:boolean};
export default function AdminOwnerManager({slug,initialOwners}:{slug:string;initialOwners:LinkedOwner[]}){
  const router=useRouter();
  const [action,setAction]=useState<'create'|'assign'|'reset'>('create');
  const [email,setEmail]=useState(''),[displayName,setName]=useState(''),[temporaryPassword,setTemporaryPassword]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState(''),[error,setError]=useState('');
  async function revoke(owner:LinkedOwner){
    if(!window.confirm(`Remove ${owner.email||owner.display_name} from ${slug}? Their account will lose access to this business.`))return;
    setBusy(true);setResult('');setError('');
    try{
      const res=await fetch('/api/admin/owners',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerId:owner.id,slug})});
      const data=await res.json();if(!res.ok)throw new Error(data.error||'Unable to remove access.');
      setResult('Owner access revoked. Other business assignments remain unchanged.');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to remove access.');}finally{setBusy(false);}
  }
  async function submit(e:React.FormEvent){
    e.preventDefault();setBusy(true);setResult('');setError('');
    const path=action==='reset'?'/api/admin/owners/reset':'/api/admin/owners';
    try{
      const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,slug,...(action==='assign'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(email)?{ownerId:email}:{email}),displayName,temporaryPassword})});
      const data=await res.json();if(!res.ok)throw new Error(data.error||'Request failed.');
      setResult(action==='create'?'Owner created. Share the temporary password securely; the owner must change it at first login.':action==='assign'?'Existing owner assigned to this business.':'Temporary password reset. Previous owner sessions are invalidated.');
      setTemporaryPassword('');setEmail('');setName('');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to continue.');}finally{setBusy(false);}
  }
  return <section className="settings-card owner-manager"><div className="eyebrow">TENANT ACCESS · PLATFORM ADMIN ONLY</div><h2>Business owner accounts</h2><p>Create a dedicated owner login or assign an existing owner to this business. Clients do not receive access to the platform admin dashboard.</p>
    <div className="owner-list">{initialOwners.length===0?<p>No owner accounts assigned yet.</p>:initialOwners.map(o=><div className="owner-list-row" key={o.id}><div><strong>{o.display_name}</strong><small>{o.email||`Facebook owner · ${o.id}`}</small></div><button disabled={busy} type="button" className="owner-remove" onClick={()=>revoke(o)}>Revoke access</button><span className="owner-state">{!o.active?'Disabled':o.force_password_change?'Setup pending':'Active'}</span></div>)}</div>
    <div className="owner-tabs"><button type="button" onClick={()=>{setAction('create');setResult('');setError('');}} className={action==='create'?'active':''}>Create owner</button><button type="button" onClick={()=>{setAction('assign');setResult('');setError('');}} className={action==='assign'?'active':''}>Assign existing</button><button type="button" onClick={()=>{setAction('reset');setResult('');setError('');}} className={action==='reset'?'active':''}>Reset password</button></div>
    <form className="owner-add" onSubmit={submit}>{action==='create'&&<><label htmlFor="owner-name">Owner name</label><input id="owner-name" required minLength={2} maxLength={100} value={displayName} onChange={e=>setName(e.target.value)} placeholder="Jane Smith"/></>}
      <label htmlFor="account-email">{action==='assign'?'Owner email or account ID':'Owner email'}</label><input id="account-email" required type={action==='assign'?'text':'email'} maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="owner@company.com"/>
      {action!=='assign'&&<><label htmlFor="temporary-password">Temporary password (12–128 characters)</label><input id="temporary-password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={temporaryPassword} onChange={e=>setTemporaryPassword(e.target.value)} placeholder="Set a strong temporary password"/><small className="owner-hint">HaloDesk does not send emails yet. Share credentials via a secure channel; never paste them into public chats.</small></>}
      {action==='assign'&&<p>Assigns an already created account to this business; its existing password stays unchanged.</p>}
      {action==='reset'&&<p>Resets the specified owner’s password across their account and invalidates existing sessions.</p>}
      <button disabled={busy} className="btn" type="submit">{busy?'Working...':action==='create'?'Create business owner →':action==='assign'?'Assign account →':'Reset owner password →'}</button>
      {result&&<p className="owner-success" role="status">{result} Owner login: <a href="/owner/login" target="_blank" rel="noopener noreferrer">/owner/login</a></p>}
      {error&&<p className="error-message" role="alert">{error}</p>}
    </form>
  </section>;
}
