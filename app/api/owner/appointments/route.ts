import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { DateTime } from 'luxon';
import { db } from '@/lib/db';
import { ownerBusiness,sameOrigin } from '@/lib/owner-auth';
import { createBooking,cancelBooking,rescheduleBooking } from '@/lib/booking';
export const runtime='nodejs';export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
  const url=new URL(req.url),access=await ownerBusiness(url.searchParams.get('slug')||'');
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  const start=url.searchParams.get('start')||'',end=url.searchParams.get('end')||'';
  const from=DateTime.fromISO(start),to=DateTime.fromISO(end);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||!from.isValid||!to.isValid||to.diff(from,'days').days>62||to<=from)return NextResponse.json({error:'Invalid date range (max 62 days).'}, {status:400});
  try{
    const sql=db();const rows=await sql`SELECT a.id,a.starts_at,a.ends_at,a.status,a.customer_name,a.customer_phone,a.customer_email,
      s.name AS service_name,sm.name AS staff_name,sm.id AS staff_id
      FROM appointments a JOIN services s ON s.id=a.service_id JOIN staff_members sm ON sm.id=a.staff_id
      WHERE a.business_id=${access.business.id}
      AND a.starts_at>=${DateTime.fromISO(start,{zone:access.business.timezone}).toUTC().toISO() as string}
      AND a.starts_at<${DateTime.fromISO(end,{zone:access.business.timezone}).toUTC().toISO() as string}
      ORDER BY a.starts_at ASC LIMIT 1000`;
    return NextResponse.json({appointments:rows,timezone:access.business.timezone},{headers:{'Cache-Control':'no-store'}});
  }catch(e){console.error('Appointment list failed',e);return NextResponse.json({error:'Could not load calendar.'},{status:503});}
}
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
    const result=await createBooking(access.business,{service_name:String(body.service_name||''),date:String(body.date||''),start_time:String(body.start_time||''),customer_name:String(body.customer_name||''),customer_phone:String(body.customer_phone||''),customer_email:typeof body.customer_email==='string'?body.customer_email:null,staff_name:typeof body.staff_name==='string'&&body.staff_name?body.staff_name:null});
    return NextResponse.json(result,{status:result.success?201:400});
  }catch(e){console.error('Manual booking failed',e);return NextResponse.json({error:'Could not book.'},{status:503});}
}
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
    const id=String(body.id||'');if(!uuid.test(id))return NextResponse.json({error:'Invalid appointment.'},{status:400});
    const result=body.action==='cancel'?await cancelBooking(access.business,id):body.action==='reschedule'?await rescheduleBooking(access.business,id,String(body.date||''),String(body.start_time||''),typeof body.staff_name==='string'&&body.staff_name?body.staff_name:null):{success:false,error:'Invalid action.'};
    return NextResponse.json(result,{status:result.success?200:400});
  }catch(e){console.error('Update appointment failed',e);return NextResponse.json({error:'Could not update appointment.'},{status:503});}
}
