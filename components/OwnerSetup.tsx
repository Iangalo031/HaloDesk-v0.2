'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from './owner-setup.module.css';
export default function OwnerSetup(){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setError('');
  try{const r=await fetch('/api/owner/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});const data=await r.json();if(!r.ok)throw Error(data.error||'Setup failed.');router.push('/owner/'+data.slug+'/brain#sources');router.refresh();}catch(e){setError(e instanceof Error?e.message:'Setup failed.');setBusy(false);}
 }
 return <><ol className={styles.steps} aria-label="Getting started"><li aria-current="step"><span/>1. Your business</li><li><span/>2. Add information</li><li><span/>3. Test your AI</li><li><span/>4. Connect</li></ol>
  <form className={styles.form} onSubmit={submit}><label htmlFor="setup-name">Business name</label><input id="setup-name" name="name" required minLength={2} maxLength={100} autoComplete="organization" placeholder="What do customers know you as?"/><label htmlFor="setup-category">Business category</label><select id="setup-category" name="category" defaultValue="Retail & e-commerce">{['Retail & e-commerce','Beauty & makeup','Health & wellness','Restaurant & café','Professional services','General services'].map(value=><option key={value}>{value}</option>)}</select><p className={styles.hint}>Helps your receptionist use guidance suited to your business.</p><label htmlFor="setup-zone">Timezone</label><input id="setup-zone" name="timezone" required defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Manila'} maxLength={80}/><p className={styles.hint}>Used for opening hours, appointments and scheduled updates. You can change it later.</p><button className="btn" disabled={busy}>{busy?'Creating workspace…':'Create workspace & add info →'}</button>{error&&<p className="error-message" role="alert">{error}</p>}</form></>;
}
