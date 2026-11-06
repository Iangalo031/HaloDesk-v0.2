'use client';
import {useCallback,useEffect,useState} from 'react';
type Row={id:string;product:string;variant:string;email:string;status:string;expires_at:string;consent_at:string;error_code:string|null};
type Data={setupRequired:boolean;mailConfigured:boolean;enabled:boolean;requests:Row[]};
export default function StockAlertsManager({slug}:{slug:string}){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirmed,setConfirmed]=useState<Record<string,boolean>>({});
 const refresh=useCallback(async()=>{const r=await fetch('/api/owner/stock-alerts?slug='+encodeURIComponent(slug),{cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load requests.');setData(d);},[slug]);
 useEffect(()=>{void refresh().catch(e=>setMessage(e.message));},[refresh]);
 async function action(body:Record<string,unknown>){setBusy(true);setMessage('');try{
  const r=await fetch('/api/owner/stock-alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})}),d=await r.json();
  if(!r.ok)throw new Error(d.error||'Could not update request.');
  setMessage(d.status==='submitted'?'Email accepted by the provider. Inbox delivery is not yet confirmed.':d.status==='delivery_unknown'?'Delivery is uncertain. Check provider logs before taking any further action.':d.status==='failed'?'The email provider rejected this send. Check configuration before retrying.':'Saved.');
  await refresh();
 }catch(e){setMessage(e instanceof Error?e.message:'Request failed.');}finally{setBusy(false);}}
 return <div>
  <section className="settings-card"><h2>Availability alerts</h2><p>Customers can opt in to one email for a specific item or variant. You confirm current stock and send the alert. HaloDesk does not monitor inventory automatically.</p>
   {data?.setupRequired&&<p role="alert">Setup required: apply db/migrate-v0.8.4.sql to your database.</p>}
   {data&&!data.mailConfigured&&<p>Email delivery requires RESEND_API_KEY, NOTIFY_FROM_EMAIL and a public HTTPS HALODESK_BASE_URL.</p>}
   <button className="btn" disabled={busy||!data||data.setupRequired||(!data.enabled&&!data.mailConfigured)} onClick={()=>void action({action:'settings',enabled:!data?.enabled})}>{data?.enabled?'Disable alerts':'Enable alerts'}</button>{' '}
   <button className="btn btn-secondary" disabled={busy} onClick={()=>void refresh().catch(e=>setMessage(e.message))}>Refresh</button>
   <p role="status">{message}</p>
  </section>
  <section className="settings-card"><h2>Customer requests</h2><p>Requests expire after 30 days. Confirm the exact size, color or model before sending. Each send goes only to the address the customer submitted.</p>
   {data?.requests.length===0&&<p>No availability requests yet.</p>}
   {data?.requests.map(row=>{const expired=new Date(row.expires_at).getTime()<=Date.now(),sendable=['pending','failed'].includes(row.status)&&!expired;return <article key={row.id} style={{padding:'16px 0',borderBottom:'1px solid #e4dff5'}}>
    <h3>{row.product}{row.variant?' — '+row.variant:''}</h3><p>{row.email} · {expired?'Expired':row.status}</p><small>Requested {new Date(row.consent_at).toLocaleString()} · Expires {new Date(row.expires_at).toLocaleDateString()}</small>
    {sendable&&<><label style={{display:'block',margin:'10px 0'}}><input type="checkbox" checked={!!confirmed[row.id]} onChange={e=>setConfirmed(v=>({...v,[row.id]:e.target.checked}))}/> I checked stock and this exact item/variant is available now.</label><button className="btn" disabled={busy||!data.enabled||!data.mailConfigured||!confirmed[row.id]} onClick={()=>void action({action:'notify',id:row.id,confirmed:true})}>Send availability email</button>{' '}</>}
    {!['cancelled','sending'].includes(row.status)&&<button className="btn btn-secondary" disabled={busy} onClick={()=>void action({action:'close',id:row.id})}>Close request</button>}
    {['sending','delivery_unknown'].includes(row.status)&&<p>Do not resend. Check the mail provider logs to avoid duplicate notifications.</p>}
   </article>;})}
  </section>
 </div>;
}
