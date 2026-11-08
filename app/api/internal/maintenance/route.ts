import {NextResponse} from 'next/server';
import {timingSafeEqual} from 'node:crypto';
import {db} from '@/lib/db';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){
 const secret=process.env.REMINDER_CRON_SECRET,token=req.headers.get('authorization')?.replace(/^Bearer /i,'')||'';
 if(!secret||secret.length<32||Buffer.byteLength(token)!==Buffer.byteLength(secret)||!timingSafeEqual(Buffer.from(token),Buffer.from(secret)))return NextResponse.json({error:'Unauthorized.'},{status:401});
 try{const sql=db();const results=await sql.transaction([
  sql`DELETE FROM preview_sessions WHERE id IN (SELECT id FROM preview_sessions WHERE expires_at<now() LIMIT 1000) RETURNING id`,
  sql`DELETE FROM rate_limits WHERE (key,bucket) IN (SELECT key,bucket FROM rate_limits WHERE bucket<now()-interval '2 days' LIMIT 5000) RETURNING key`,
  sql`DELETE FROM chat_leases WHERE expires_at<now()`,
  sql`DELETE FROM booking_confirmations WHERE created_at<now()-interval '1 day'`,
  sql`DELETE FROM business_catalog_color_cache WHERE (business_id,input_hash) IN
    (SELECT business_id,input_hash FROM business_catalog_color_cache WHERE last_used_at<now()-interval '90 days' LIMIT 1000)`,
  sql`DELETE FROM business_catalog_color_usage WHERE day<(now() AT TIME ZONE 'UTC')::date-60`
 ]);return NextResponse.json({ok:true,expired_previews:results[0].length},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Maintenance unavailable.'},{status:503});}
}
