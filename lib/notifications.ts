import { db, type Business } from './db';

type BookingMail={id:string;service:string;customer_name:string;customer_email:string|null;date:string;time:string;staff_name?:string};
export async function notifyBooking(business:Business, appointment:BookingMail, type:'confirmed'|'cancelled'|'rescheduled'|'reminder') {
  const email=appointment.customer_email;
  if(!email) return 'no_email';
  const apiKey=process.env.RESEND_API_KEY;
  const sender=process.env.NOTIFY_FROM_EMAIL;
  let status:'sent'|'failed'|'disabled'='disabled', error='';
  if(apiKey && sender){
    try {
      const subject=type==='confirmed'?'Appointment confirmed':type==='cancelled'?'Appointment cancelled':type==='reminder'?'Appointment reminder':'Appointment updated';
      const res=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{'Authorization':`Bearer ${apiKey}`,'Content-Type':'application/json','Idempotency-Key':`halodesk-${type}-${appointment.id}-${appointment.date}-${appointment.time}`},
        body:JSON.stringify({from:sender,to:[email],subject:`${subject} — ${business.name}`,
          text:`Hello ${appointment.customer_name},\n\n${subject} at ${business.name}.\nService: ${appointment.service}\nDate: ${appointment.date}\nTime: ${appointment.time} (${business.timezone})\nStaff: ${appointment.staff_name||'Assigned receptionist'}\n\nIf you need changes, please contact ${business.name} directly.\n`}),
        signal:AbortSignal.timeout(9000)
      });
      if(!res.ok){error=`Provider response ${res.status}`;status='failed';}else status='sent';
    } catch(e){status='failed';error=e instanceof Error?e.message.slice(0,160):'unknown';}
  }
  try{
    const sql=db();
    await sql`INSERT INTO email_events(business_id,appointment_id,event_type,recipient,status,error)
      VALUES (${business.id},${appointment.id},${type},${email},${status},${error})`;
  }catch(e){console.error('Email event log error',e);}
  return status;
}
