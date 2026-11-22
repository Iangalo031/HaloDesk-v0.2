'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from './owner-setup.module.css';
export default function OwnerSetup(){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [zone,setZone]=useState('UTC'),[allZones,setAllZones]=useState<string[]>([]);
 useEffect(()=>{setZone(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');setAllZones((Intl as typeof Intl & {supportedValuesOf?:(key:string)=>string[]}).supportedValuesOf?.('timeZone')??[]);},[]);
 const zones=Array.from(new Set([zone,'Asia/Manila','Asia/Hong_Kong','Asia/Singapore','Asia/Tokyo','Australia/Sydney','Europe/London','Europe/Paris','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','UTC',...allZones]));
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setError('');
  try{const r=await fetch('/api/owner/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});const data=await r.json();if(!r.ok)throw Error(data.error||'Setup failed.');router.push('/owner/'+data.slug+'/brain#sources');router.refresh();}catch(e){setError(e instanceof Error?e.message:'Setup failed.');setBusy(false);}
 }
 return <><ol className={styles.steps} aria-label="Getting started"><li aria-current="step"><span/>1. Your business</li><li><span/>2. Add information</li><li><span/>3. Test your AI</li><li><span/>4. Connect</li></ol>
  <form className={styles.form} onSubmit={submit}><label htmlFor="setup-name">Business name</label><input id="setup-name" name="name" required minLength={2} maxLength={100} autoComplete="organization" placeholder="What do customers know you as?"/><label htmlFor="setup-category">Business category</label><select id="setup-category" name="category" defaultValue="" required><option value="" disabled>Choose your business type</option>{['Retail & e-commerce','Beauty & makeup','Dental & medical clinic','Health & wellness','Restaurant & café','Professional services','General services'].map(value=><option key={value}>{value}</option>)}</select><p className={styles.hint}>Helps your receptionist use guidance suited to your business.</p><label htmlFor="setup-zone">Business time zone</label><select id="setup-zone" name="timezone" value={zone} onChange={event=>setZone(event.target.value)}>{zones.map(value=><option value={value} key={value}>{value==='Asia/Manila'?'Philippines (Manila)':value==='UTC'?'Coordinated Universal Time (UTC)':value.replaceAll('_',' ').replace('/',' / ')}</option>)}</select><p className={styles.hint}>Detected from your device. Choose the time zone where your business operates. You can change it later.</p><button className="btn" disabled={busy}>{busy?'Creating workspace…':'Create workspace'}</button>{error&&<p className="error-message" role="alert">{error}</p>}</form></>;
}
