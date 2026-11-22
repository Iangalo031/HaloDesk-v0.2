import {db,type Business} from './db';
import {DateTime} from 'luxon';
import {aiUsageCaps,type BusinessUsage} from './ai-usage-model';
export const planLimits={free:30,growth:1200,scale:5000} as const;
export async function reserveConversation(business:Business,session:string){
 const sql=db();const rows=await sql`SELECT halodesk_claim_conversation(${business.id}::uuid,${session}::uuid) AS allowed`;
 return rows[0]?.allowed===true;
}
export async function businessUsage(business:Business):Promise<BusinessUsage>{
 const sql=db();const rows=await sql`SELECT plan,status,trial_ends_at FROM business_entitlements WHERE business_id=${business.id}`;
 const today=DateTime.now().setZone(business.timezone);
 const utc=DateTime.utc();
 const [counts]=await sql`SELECT coalesce(sum(requests) FILTER(WHERE day=${utc.toISODate()}::date),0) AS daily,
   coalesce(sum(requests),0) AS monthly FROM daily_usage WHERE business_id=${business.id}
   AND day>=${utc.startOf('month').toISODate()}::date AND day<${utc.plus({months:1}).startOf('month').toISODate()}::date`;
 const [settings]=await sql`SELECT daily_limit,monthly_limit,revision FROM business_ai_limits WHERE business_id=${business.id}`;
 const limits={daily:Number(settings?.daily_limit??aiUsageCaps.daily),monthly:Number(settings?.monthly_limit??aiUsageCaps.monthly),revision:Number(settings?.revision??0)};
 const common={daily_requests:Number(counts?.daily??0),daily_limit:limits.daily,
   monthly_requests:Number(counts?.monthly??0),monthly_limit:limits.monthly,
   daily_resets_at:utc.plus({days:1}).startOf('day').toISO()!,monthly_resets_at:utc.plus({months:1}).startOf('month').toISO()!,
   timezone:business.timezone,limits,platform_caps:aiUsageCaps,billing_enabled:false as const};
 if(!rows.length)return {plan:'legacy',status:'active',...common};
 const e=rows[0];const period=e.status==='trial'?'1970-01-01':today.startOf('month').toISODate();
 const usage=await sql`SELECT conversations FROM conversation_allowances WHERE business_id=${business.id} AND period_start=${period}`;
 return {plan:e.plan,status:e.status==='trial'&&new Date(e.trial_ends_at)<=new Date()?'expired':e.status,trial_ends_at:e.trial_ends_at,conversations:Number(usage[0]?.conversations||0),limit:e.status==='trial'?30:planLimits[e.plan as keyof typeof planLimits],...common};
}
