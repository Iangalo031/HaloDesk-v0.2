import {NextResponse} from 'next/server';
import {ownerBusiness} from '@/lib/owner-auth';
import {db} from '@/lib/db';
import {requireSameOrigin,boundedJson,rateLimit,RequestError} from '@/lib/request-security';
import {stockMailConfigured,sendStockAlert} from '@/lib/stock-alerts';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const a=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');if(!a)throw new RequestError('Not authorized.',403);
 const setupRequired=typeof a.business.stock_alerts_enabled!=='boolean';
 const requests=setupRequired?[]:await db()`SELECT id,product,variant,email,language,status,consent_at,expires_at,claimed_at,provider_id,error_code FROM stock_alert_requests WHERE business_id=${a.business.id} ORDER BY consent_at DESC LIMIT 200`;
 return NextResponse.json({setupRequired,enabled:a.business.stock_alerts_enabled===true,mailConfigured:stockMailConfigured(),requests},{headers:noStore});
}catch(e){return apiError(e);}}
export async function POST(req:Request){try{
 requireSameOrigin(req);const b=await boundedJson(req,4000),a=await ownerBusiness(String(b.slug||''));if(!a)throw new RequestError('Not authorized.',403);
 if(typeof a.business.stock_alerts_enabled!=='boolean')throw new RequestError('Apply db/migrate-v0.8.4.sql before enabling alerts.',409);
 const sql=db();
 if(b.action==='settings'){
  if(typeof b.enabled!=='boolean')throw new RequestError('Choose enabled or disabled.');
  if(b.enabled&&!stockMailConfigured())throw new RequestError('Configure email delivery and the public HTTPS URL first.',409);
  await sql`UPDATE businesses SET stock_alerts_enabled=${b.enabled} WHERE id=${a.business.id}`;
  return NextResponse.json({ok:true},{headers:noStore});
 }
 if(b.action==='notify'){
  await rateLimit('stock-mail:'+a.business.id,30);await rateLimit('stock-mail-global',150);
  return NextResponse.json(await sendStockAlert(a.business,String(b.id||''),a.owner.id,b.confirmed),{headers:noStore});
 }
 if(b.action==='close'){
  if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))throw new RequestError('Invalid request.');
  const rows=await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now() WHERE id=${b.id} AND business_id=${a.business.id} AND status!='sending' RETURNING id`;
  if(!rows.length)throw new RequestError('Request not found or currently sending.',409);
  return NextResponse.json({ok:true},{headers:noStore});
 }
 throw new RequestError('Unknown action.');
}catch(e){return apiError(e);}}
