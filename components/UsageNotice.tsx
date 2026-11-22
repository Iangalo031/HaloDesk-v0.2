'use client';
import Link from 'next/link';
import {AIUsageSummary,useBusinessUsage} from './AIUsageSettings';
import styles from './ai-usage.module.css';
import type {BusinessUsage} from '@/lib/ai-usage-model';
export default function UsageNotice({slug,initial}:{slug:string;initial?:BusinessUsage}){
 const {usage,error,loading,reload}=useBusinessUsage(slug,initial);
 return <section className={styles.notice} aria-label="AI usage">
  <div className={styles.heading}><h2>AI usage</h2><Link href={`/owner/${slug}/settings#usage`}>Manage usage limits</Link></div>
  {loading&&!usage?<p role="status">Loading usage…</p>:!usage?<div role="alert"><p>{error}</p><button className="btn btn-secondary" onClick={reload}>Try again</button></div>:<>
   {error&&<p role="alert">We couldn’t refresh usage. The last loaded values are shown.</p>}
   <AIUsageSummary usage={usage}/>
   {usage.limit!==undefined&&<p>{usage.conversations?.toLocaleString()} / {usage.limit.toLocaleString()} plan conversations {usage.status==='trial'?'during your trial':'this month'}.</p>}
   {usage.status==='expired'&&<p role="status">Your trial has ended. Your staff inbox remains available.</p>}
  </>}
 </section>;
}
