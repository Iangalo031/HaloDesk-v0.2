'use client';
import {useCallback,useEffect,useState} from 'react';
type Prefs={booking_created:boolean;booking_cancelled:boolean;booking_rescheduled:boolean;new_conversation:boolean;human_takeover:boolean};
const labels:Record<keyof Prefs,string>={booking_created:'New appointment booked',booking_cancelled:'Appointment cancellation',booking_rescheduled:'Appointment rescheduled',new_conversation:'New customer starts chatting',human_takeover:'Human takeover requested'};
const keys=Object.keys(labels) as (keyof Prefs)[];
export default function OwnerNotificationSettings({slug,inDialog=false}:{slug:string;inDialog?:boolean}){
 const [prefs,setPrefs]=useState<Prefs|null>(null),[email,setEmail]=useState(''),[provider,setProvider]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const load=useCallback(async()=>{try{const r=await fetch(`/api/owner/notifications?slug=${encodeURIComponent(slug)}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error);setPrefs(j.enabled);setEmail(j.email);setProvider(j.provider_configured);}catch(e){setMsg(e instanceof Error?e.message:'Could not load notification preferences.');}},[slug]);
 useEffect(()=>{void load();},[load]);
 async function save(){if(!prefs)return;setBusy(true);setMsg('');try{const r=await fetch('/api/owner/notifications',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,enabled:prefs})});const j=await r.json();if(!r.ok)throw Error(j.error);setMsg('Notification preferences saved.');}catch(e){setMsg(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}}
 return <section className="settings-card v4-notify">{!inDialog&&<h2>Owner email alerts</h2>}<p>Choose when HaloDesk should email <strong>{email||'your owner account'}</strong>. Each owner can set their own preferences.</p>
 {prefs?keys.map(k=><label key={k} className="v4-toggle"><input type="checkbox" checked={prefs[k]} onChange={e=>setPrefs({...prefs,[k]:e.target.checked})}/><span>{labels[k]}</span></label>):<p>Loading preferences…</p>}
 {!provider&&<p className="v4-warning">Email delivery is disabled until you configure RESEND_API_KEY and NOTIFY_FROM_EMAIL on the server. Settings can be saved now.</p>}
 <button type="button" className="btn" disabled={!prefs||busy} onClick={save}>{busy?'Saving…':'Save email preferences'}</button>{msg&&<p role="status">{msg}</p>}
 </section>;
}
