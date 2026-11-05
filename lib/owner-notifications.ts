import { db, type Business } from './db';

export const ownerEventKeys=['booking_created','booking_cancelled','booking_rescheduled','new_conversation','human_takeover'] as const;
export type OwnerEvent=(typeof ownerEventKeys)[number];
export const ownerEventLabels:Record<OwnerEvent,string>={
  booking_created:'New appointment',booking_cancelled:'Appointment cancelled',booking_rescheduled:'Appointment rescheduled',
  new_conversation:'New customer conversation',human_takeover:'Human takeover requested'
};
const emailRegex=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function notifyOwners(business:Business,event:OwnerEvent,details:string,opts:{appointmentId?:string;sessionId?:string}={}){
  if(!process.env.RESEND_API_KEY||!process.env.NOTIFY_FROM_EMAIL)return 'disabled';
  const sql=db();
  // Column selection is static; event is checked against known enum before querying.
  if(!ownerEventKeys.includes(event))return 'unsupported';
  const owners=await sql`SELECT u.email, p.booking_created,p.booking_cancelled,p.booking_rescheduled,p.new_conversation,p.human_takeover
    FROM business_memberships m JOIN owner_users u ON u.id=m.owner_user_id
    JOIN owner_notification_preferences p ON p.business_id=m.business_id AND p.owner_user_id=m.owner_user_id
    WHERE m.business_id=${business.id} AND m.active=true AND u.active=true`;
  const eligible=owners.filter((o:any)=>o[event]===true && emailRegex.test(String(o.email)));
  if(!eligible.length)return 'not_enabled';
  await Promise.allSettled(eligible.map(async(owner:any)=>{
    const email=String(owner.email),idempotency=`halodesk-owner-${event}-${opts.appointmentId||opts.sessionId||Date.now()}-${email}`;
    let status:'sent'|'failed'='failed',error='';
    try{
      const res=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':idempotency.slice(0,200)},
        body:JSON.stringify({from:process.env.NOTIFY_FROM_EMAIL,to:[email],subject:`${ownerEventLabels[event]} — ${business.name}`,
          text:`HaloDesk notification for ${business.name}\n\n${ownerEventLabels[event]}\n\n${details.slice(0,1300)}\n\nSign in to HaloDesk to review or respond.\n`}),
        signal:AbortSignal.timeout(6500)
      });
      if(res.ok)status='sent';else error=`Provider HTTP ${res.status}`;
    }catch(e){error=e instanceof Error?e.message.slice(0,120):'Mail error';}
    try{await sql`INSERT INTO email_events(business_id,appointment_id,event_type,recipient,status,error)
      VALUES(${business.id},${opts.appointmentId||null},${`owner_${event}`},${email},${status},${error})`;}catch(err){console.error('Owner email event log error',err);}
  }));
  return 'processed';
}

export async function notifyFirstConversation(business:Business,sessionId:string){
  // Insert claim ensures at most one new-conversation email burst per session.
  const sql=db();
  const claimed=await sql`INSERT INTO chat_notification_claims(business_id,session_id) VALUES(${business.id},${sessionId})
    ON CONFLICT DO NOTHING RETURNING session_id`;
  if(claimed.length)await notifyOwners(business,'new_conversation',`A new customer has started chatting. Open the Live Inbox for ${business.name} to reply or take over.`,{sessionId});
}
