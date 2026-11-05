import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { DateTime } from 'luxon';
import { db,findBusiness } from '@/lib/db';
import { notifyBooking } from '@/lib/notifications';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){
  const configured=process.env.REMINDER_CRON_SECRET;
  const token=req.headers.get('authorization')?.replace(/^Bearer /i,'')||'';
  if(!configured||configured.length<32||!token||Buffer.byteLength(token)!==Buffer.byteLength(configured)||!timingSafeEqual(Buffer.from(token),Buffer.from(configured)))return NextResponse.json({error:'Unauthorized.'},{status:401});
  if(!process.env.RESEND_API_KEY||!process.env.NOTIFY_FROM_EMAIL)return NextResponse.json({error:'Email provider not configured.'},{status:503});
  try{
    const sql=db();
    const appointments=await sql`SELECT a.id,a.starts_at,a.customer_name,a.customer_email,
        s.name AS service_name,sm.name AS staff_name,b.slug AS business_slug
      FROM appointments a JOIN businesses b ON b.id=a.business_id JOIN services s ON s.id=a.service_id JOIN staff_members sm ON sm.id=a.staff_id
      WHERE a.status='confirmed' AND b.active=true AND a.customer_email IS NOT NULL
        AND a.starts_at >= now()+interval '23 hours' AND a.starts_at < now()+interval '25 hours'
      ORDER BY a.starts_at LIMIT 100`;
    let processed=0,sent=0,failed=0;
    for(const a of appointments){
      const appointmentId=String(a.id);
      // Avoid duplicate sends across concurrent scheduled invocations.
      const claim=await sql`INSERT INTO reminder_claims(appointment_id,status) VALUES(${appointmentId},'processing')
        ON CONFLICT (appointment_id) DO UPDATE SET status='processing',claimed_at=now()
        WHERE (reminder_claims.status='failed' AND reminder_claims.claimed_at < now()-interval '10 minutes')
          OR (reminder_claims.status='processing' AND reminder_claims.claimed_at < now()-interval '20 minutes')
        RETURNING appointment_id`;
      if(!claim.length)continue;
      processed++;
      try{
        const business=await findBusiness(String(a.business_slug));
        if(!business)throw new Error('Business not found');
        const local=DateTime.fromJSDate(new Date(a.starts_at)).setZone(business.timezone);
        const result=await notifyBooking(business,{id:appointmentId,service:String(a.service_name),customer_name:String(a.customer_name),customer_email:String(a.customer_email),date:local.toISODate() as string,time:local.toFormat('HH:mm'),staff_name:String(a.staff_name)},'reminder');
        const success=result==='sent';await sql`UPDATE reminder_claims SET status=${success?'sent':'failed'},claimed_at=now() WHERE appointment_id=${appointmentId}`;
        if(success)sent++;else failed++;
      }catch(e){console.error('Reminder send failed',e);failed++;await sql`UPDATE reminder_claims SET status='failed',claimed_at=now() WHERE appointment_id=${appointmentId}`;}
    }
    return NextResponse.json({ok:true,processed,sent,failed},{headers:{'Cache-Control':'no-store'}});
  }catch(e){console.error('Reminder dispatch error',e);return NextResponse.json({error:'Reminder dispatch failed.'},{status:503});}
}
