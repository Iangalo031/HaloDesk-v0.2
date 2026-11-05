'use client';
import {useEffect,useState} from 'react';
export default function UsageNotice({slug}:{slug:string}){
 const [usage,setUsage]=useState<any>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true;fetch(`/api/owner/usage?slug=${encodeURIComponent(slug)}`,{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(live)setUsage(d);}).catch(()=>{if(live)setError('Usage information is unavailable. Check the staged v0.5 migration in your development database.');});return()=>{live=false;};},[slug]);
 return <section className="usage-notice" aria-label="Plan and usage">{error?<p>{error}</p>:!usage?<p>Loading usage…</p>:<><strong>{usage.plan==='legacy'?'Existing account':usage.plan.toUpperCase()} · {usage.status}</strong>{usage.limit!==undefined&&<p>{usage.conversations} / {usage.limit} AI conversations {usage.status==='trial'?'during trial':'this month'}</p>}<p>{usage.daily_requests} / {usage.daily_limit} daily AI requests</p>{usage.trial_ends_at&&<p>Trial ends {new Date(usage.trial_ends_at).toLocaleString()}.</p>}<small>Billing is disabled. Human inbox access remains available when AI limits are reached.</small></>}</section>;
}
