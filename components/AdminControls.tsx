'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export default function AdminControls(){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter();
  const [name,setName]=useState(''),[slug,setSlug]=useState(''),[category,setCategory]=useState(''),[description,setDescription]=useState(''),[instructions,setInstructions]=useState('');
  async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');
    try{const res=await fetch('/api/admin/businesses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,slug,category,description,instructions})});const data=await res.json();if(!res.ok)throw new Error(data.error||'Unable to create business.');setOpen(false);setName('');setSlug('');setCategory('');setDescription('');setInstructions('');router.refresh();}catch(e){setError(e instanceof Error?e.message:'Unable to create business');}finally{setBusy(false);}}
  async function logout(){await fetch('/api/admin/logout',{method:'POST'});router.push('/login');router.refresh();}
  return <><div className="dashboard-actions"><button className="btn" onClick={()=>setOpen(!open)} type="button">{open?'Close form':'＋ Add business'}</button><button className="btn btn-secondary" onClick={logout} type="button">Log out</button></div>
    {open&&<form className="create-form" onSubmit={create}><h3>Add a new business</h3><p>New businesses begin with an empty service catalog and unverified hours. Open business settings to confirm hours, add real services and assign an owner.</p>
    <div className="form-row"><div><label>Business name</label><input required maxLength={100} value={name} onChange={e=>{setName(e.target.value);setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));}} placeholder="Example Hair Salon"/></div><div><label>URL slug</label><input required maxLength={65} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>setSlug(e.target.value)} placeholder="example-hair-salon"/></div></div>
    <div className="form-row"><div><label>Business category</label><input value={category} maxLength={60} onChange={e=>setCategory(e.target.value)} placeholder="Hair Salon"/></div><div><label>Business description</label><input value={description} maxLength={1000} onChange={e=>setDescription(e.target.value)} placeholder="What services you offer"/></div></div><label>AI receptionist instructions</label><textarea value={instructions} maxLength={2500} onChange={e=>setInstructions(e.target.value)} placeholder="Be friendly, respond in Tagalog or English..." rows={3}/><button disabled={busy} className="btn" type="submit">{busy?'Creating...':'Create business →'}</button>{error&&<p className="error-message">{error}</p>}</form>}
  </>;
}
