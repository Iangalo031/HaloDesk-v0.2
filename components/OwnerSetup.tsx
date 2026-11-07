'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
export default function OwnerSetup(){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setError('');
  try{const r=await fetch('/api/owner/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});const data=await r.json();if(!r.ok)throw Error(data.error||'Setup failed.');router.push('/owner/'+data.slug+'/channels');router.refresh();}catch(e){setError(e instanceof Error?e.message:'Setup failed.');setBusy(false);}
 }
 return <form onSubmit={submit}><label htmlFor="setup-name">Business name</label><input id="setup-name" name="name" required minLength={2} maxLength={100} autoComplete="organization"/><label htmlFor="setup-category">Business category</label><select id="setup-category" name="category" defaultValue="Retail & e-commerce">{['Retail & e-commerce','Beauty & makeup','Health & wellness','Restaurant & café','Professional services','General services'].map(value=><option key={value}>{value}</option>)}</select><label htmlFor="setup-zone">Timezone</label><input id="setup-zone" name="timezone" required defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Manila'} maxLength={80}/><button className="btn" disabled={busy}>{busy?'Creating workspace…':'Create my trial workspace →'}</button>{error&&<p className="error-message" role="alert">{error}</p>}</form>;
}
