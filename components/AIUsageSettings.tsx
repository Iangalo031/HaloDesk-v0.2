'use client';
import {useCallback,useEffect,useId,useState,type FormEvent} from 'react';
import {usageState,type BusinessUsage} from '@/lib/ai-usage-model';
import styles from './ai-usage.module.css';

export function useBusinessUsage(slug:string,initial?:BusinessUsage){
  const [usage,setUsage]=useState<BusinessUsage|null>(initial??null),[error,setError]=useState(''),[loading,setLoading]=useState(!initial);
  const load=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);setError('');
    try{
      const response=await fetch('/api/owner/usage?slug='+encodeURIComponent(slug),{cache:'no-store',signal});
      const data=await response.json();
      if(!response.ok)throw Error('We couldn’t load usage right now. Please try again.');
      if(!signal?.aborted)setUsage(data);
    }catch(reason){if(!signal?.aborted)setError(reason instanceof Error?reason.message:'We couldn’t load usage.');}
    finally{if(!signal?.aborted)setLoading(false);}
  },[slug]);
  useEffect(()=>{if(initial){setUsage(initial);setLoading(false);return;}const controller=new AbortController();void load(controller.signal);return ()=>controller.abort();},[load,initial]);
  return {usage,setUsage,error,loading,reload:()=>void load()};
}
export function AIUsageSummary({usage}:{usage:BusinessUsage}){
  const state=usageState(usage);
  const date=(iso:string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:usage.timezone}).format(new Date(iso));
  return <>
    <div className={styles.status} data-state={state} role="status"><strong>{state==='paused'?'AI usage limit reached':state==='near-limit'?'You’re approaching your AI limit':'AI usage is within your limits'}</strong>
      <p>{state==='paused'?'Further AI requests pause until a limit resets or you raise your limit within the workspace allowance.':state==='near-limit'?'Review your usage before it reaches the limit.':'Set limits that suit your business. Usage is shared across this workspace.'}</p></div>
    <div className={styles.meters}>{[
      {label:'Today',used:usage.daily_requests,limit:usage.daily_limit,reset:usage.daily_resets_at},
      {label:'This month',used:usage.monthly_requests,limit:usage.monthly_limit,reset:usage.monthly_resets_at},
    ].map(item=><article key={item.label} className={styles.meter}><span>{item.label}</span><strong>{item.used.toLocaleString()} <small>{item.limit===0?'used · Paused':'/ '+item.limit.toLocaleString()}</small></strong>
      <progress aria-label={item.label+' AI usage'} value={Math.min(item.used,item.limit||1)} max={item.limit||1}/>
      <p>{Math.max(0,item.limit-item.used).toLocaleString()} requests left</p><small>Resets {date(item.reset)}</small></article>)}</div>
  </>;
}
export default function AIUsageSettings({slug,onBusyChange}:{slug:string;onBusyChange?:(value:boolean)=>void}){
  const {usage,setUsage,error,loading,reload}=useBusinessUsage(slug),id=useId();
  const [daily,setDaily]=useState(''),[monthly,setMonthly]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[saveError,setSaveError]=useState('');
  useEffect(()=>{if(usage){setDaily(String(usage.limits.daily));setMonthly(String(usage.limits.monthly));}},[usage]);
  async function save(event:FormEvent){
    event.preventDefault();if(!usage||busy)return;
    setBusy(true);onBusyChange?.(true);setNotice('');setSaveError('');
    try{
      const response=await fetch('/api/owner/usage',{method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({slug,daily:Number(daily),monthly:Number(monthly),revision:usage.limits.revision})});
      const data=await response.json();if(!response.ok)throw Error(data.error||'Your limits could not be saved. Please try again.');
      setUsage(data);setNotice('Limits saved. Your existing usage has been kept.');
    }catch(reason){setSaveError(reason instanceof Error?reason.message:'Your limits could not be saved.');}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  if(loading&&!usage)return <p role="status">Loading your AI usage…</p>;
  if(!usage)return <div role="alert"><p>{error}</p><button className="btn btn-secondary" onClick={reload}>Try again</button></div>;
  const changed=daily!==String(usage.limits.daily)||monthly!==String(usage.limits.monthly);
  return <div className={styles.panel}>
    <p className={styles.intro}>Keep AI usage predictable. These controls protect the allowance for this business.</p>
    {error&&<p role="alert">We couldn’t refresh usage. The last loaded values are shown. <button type="button" className="btn btn-secondary" onClick={reload}>Try again</button></p>}
    <AIUsageSummary usage={usage}/>
    <form onSubmit={save} className={styles.form}>
      <fieldset disabled={busy}><legend>Your usage limits</legend><div className={styles.fields}>
        <label htmlFor={id+'-daily'}>Daily request limit<input id={id+'-daily'} type="number" required min="0" max={usage.platform_caps.daily} step="1" inputMode="numeric" value={daily} onChange={e=>{setDaily(e.target.value);setNotice('');}} aria-describedby={id+'-limits'}/></label>
        <label htmlFor={id+'-monthly'}>Monthly request limit<input id={id+'-monthly'} type="number" required min="0" max={usage.platform_caps.monthly} step="1" inputMode="numeric" value={monthly} onChange={e=>{setMonthly(e.target.value);setNotice('');}} aria-describedby={id+'-limits'}/></label>
      </div><p id={id+'-limits'}>Up to {usage.platform_caps.daily.toLocaleString()} daily and {usage.platform_caps.monthly.toLocaleString()} monthly. Set either limit to 0 to pause new AI requests.</p>
      {changed&&(Number(daily)<=usage.daily_requests||Number(monthly)<=usage.monthly_requests)&&<p className={styles.warning}>These limits will pause new AI requests as soon as you save.</p>}
      <button className="btn" disabled={!changed||busy}>{busy?'Saving limits…':'Save usage limits'}</button></fieldset>
      {notice&&<p role="status" className={styles.success}>{notice}</p>}{saveError&&<div role="alert"><p className={styles.error}>{saveError}</p><button type="button" className="btn btn-secondary" disabled={busy} onClick={reload}>Reload usage and limits</button></div>}
    </form>
    <details className={styles.explainer}><summary>What counts as an AI request?</summary><p>Requests include AI-generated replies, document analysis, website service analysis, photo color analysis, summaries, and suggestions from staff answers. One action can use more than one request. Attempts sent to the AI provider count even if they fail.</p><p>Reading website pages, cached results, and staff replies do not use these requests. The public website preview has a separate allowance.</p><p>Limits reset at midnight UTC; the times above are shown in your business time zone. Changing business details or replacing its information keeps the same usage. These are request limits, rather than an exact money budget.</p></details>
    <div className={styles.help}><strong>Your team can keep helping</strong><p>Staff replies and existing bookings remain available when this limit is reached. Your plan’s conversation allowance and other safety limits still apply.</p></div>
  </div>;
}
