import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { ownerBusiness,sameOrigin } from '@/lib/owner-auth';
import { db } from '@/lib/db';
import { ownerEventKeys } from '@/lib/owner-notifications';
export const runtime='nodejs';export const dynamic='force-dynamic';
const defaultSettings={booking_created:false,booking_cancelled:false,booking_rescheduled:false,new_conversation:false,human_takeover:false};
export async function GET(req:Request){
 const access=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');
 if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
 const sql=db();const rows=await sql`SELECT booking_created,booking_cancelled,booking_rescheduled,new_conversation,human_takeover
  FROM owner_notification_preferences WHERE owner_user_id=${access.owner.id} AND business_id=${access.business.id}`;
 return NextResponse.json({email:access.owner.email,enabled:rows[0]||defaultSettings,provider_configured:!!(process.env.RESEND_API_KEY&&process.env.NOTIFY_FROM_EMAIL)},{headers:{'Cache-Control':'no-store'}});
}
export async function PUT(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
 try{
  const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  const value=body.enabled;
  if(!value||typeof value!=='object'||ownerEventKeys.some(k=>typeof value[k]!=='boolean'))return NextResponse.json({error:'All preference switches must be true or false.'},{status:400});
  const sql=db();await sql`INSERT INTO owner_notification_preferences(owner_user_id,business_id,booking_created,booking_cancelled,booking_rescheduled,new_conversation,human_takeover)
   VALUES (${access.owner.id},${access.business.id},${value.booking_created},${value.booking_cancelled},${value.booking_rescheduled},${value.new_conversation},${value.human_takeover})
   ON CONFLICT(owner_user_id,business_id) DO UPDATE SET booking_created=EXCLUDED.booking_created,booking_cancelled=EXCLUDED.booking_cancelled,
   booking_rescheduled=EXCLUDED.booking_rescheduled,new_conversation=EXCLUDED.new_conversation,human_takeover=EXCLUDED.human_takeover,updated_at=now()`;
  return NextResponse.json({ok:true});
 }catch(e){console.error('Notification preferences error',e);return NextResponse.json({error:'Could not save preferences.'},{status:503});}
}
