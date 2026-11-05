import {db,type Business} from './db';
import {DateTime} from 'luxon';
export const planLimits={free:30,growth:1200,scale:5000} as const;
export async function reserveConversation(business:Business,session:string){
 const sql=db();const rows=await sql`SELECT halodesk_claim_conversation(${business.id}::uuid,${session}::uuid) AS allowed`;
 return rows[0]?.allowed===true;
}
export async function businessUsage(business:Business){
 const sql=db();const rows=await sql`SELECT plan,status,trial_ends_at FROM business_entitlements WHERE business_id=${business.id}`;
 const today=DateTime.now().setZone(business.timezone);
 const daily=await sql`SELECT requests FROM daily_usage WHERE business_id=${business.id} AND day=${today.toISODate()}`;
 if(!rows.length)return {plan:'legacy',status:'active',daily_requests:Number(daily[0]?.requests||0),daily_limit:150,billing_enabled:false};
 const e=rows[0];const period=e.status==='trial'?'1970-01-01':today.startOf('month').toISODate();
 const usage=await sql`SELECT conversations FROM conversation_allowances WHERE business_id=${business.id} AND period_start=${period}`;
 return {plan:e.plan,status:e.status==='trial'&&new Date(e.trial_ends_at)<=new Date()?'expired':e.status,trial_ends_at:e.trial_ends_at,conversations:Number(usage[0]?.conversations||0),limit:e.status==='trial'?30:planLimits[e.plan as keyof typeof planLimits],daily_requests:Number(daily[0]?.requests||0),daily_limit:150,billing_enabled:false};
}
