import {NextResponse} from 'next/server';
import {ownerBusiness} from '@/lib/owner-auth';
import {db} from '@/lib/db';
import {requireSameOrigin,boundedJson,rateLimit,RequestError} from '@/lib/request-security';
import {sendStockAlert} from '@/lib/stock-alerts';
import {channelReadiness} from '@/lib/channels';
import {dispatchChannelWorker} from '@/lib/channel-worker';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const a=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');if(!a)throw new RequestError('Not authorized.',403);
 const setupRequired=typeof a.business.stock_alerts_enabled!=='boolean'||typeof a.business.brain_revision!=='number';
 const requests=setupRequired?[]:await db()`SELECT r.id,r.product,r.variant,r.language,
   r.delivery_channel,r.consent_at,r.expires_at,
   COALESCE(o.status,CASE
     WHEN r.delivery_channel='web' AND r.status='submitted' THEN 'posted'
     WHEN r.delivery_channel='messenger' AND r.status='sending' THEN 'delivery_unknown'
     ELSE r.status END) AS status,
   COALESCE(NULLIF(o.error,''),r.error_code) AS error_code,
   COALESCE(c.subscribed AND c.expires_at>now() AND v.last_customer_message_at>now()-interval '24 hours' AND ${channelReadiness().messenger},false) AS reply_window_open
   FROM stock_alert_requests r LEFT JOIN channel_outgoing o ON o.id=r.outgoing_id
   LEFT JOIN business_channels c ON c.id=r.channel_id AND c.business_id=r.business_id
   LEFT JOIN channel_conversations v ON v.business_id=r.business_id AND v.session_id=r.session_id AND v.channel_id=c.id
   WHERE r.business_id=${a.business.id} ORDER BY r.consent_at DESC LIMIT 200`;
 return NextResponse.json({setupRequired,enabled:a.business.stock_alerts_enabled===true,requests},{headers:noStore});
}catch(e){return apiError(e);}}
export async function POST(req:Request){try{
 requireSameOrigin(req);const b=await boundedJson(req,4000),a=await ownerBusiness(String(b.slug||''));if(!a)throw new RequestError('Not authorized.',403);
 if(typeof a.business.stock_alerts_enabled!=='boolean'||typeof a.business.brain_revision!=='number')
  throw new RequestError('Apply db/migrate-v0.9.27.sql before enabling alerts.',409);
 const sql=db();
 if(b.action==='settings'){
  if(typeof b.enabled!=='boolean')throw new RequestError('Choose enabled or disabled.');
  const rows=await sql`UPDATE businesses SET stock_alerts_enabled=${b.enabled}
    WHERE id=${a.business.id} AND brain_revision=${a.business.brain_revision}
    AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${a.owner.id}
      AND m.role='owner' AND m.active) RETURNING id`;
  if(!rows.length)throw new RequestError('Workspace settings changed. Refresh and try again.',409);
  return NextResponse.json({ok:true},{headers:noStore});
 }
 if(b.action==='notify'){
  await rateLimit('stock-mail:'+a.business.id,30);await rateLimit('stock-mail-global',150);
  const result=await sendStockAlert(a.business,String(b.id||''),a.owner.id,b.confirmed);
  if(result.channel==='messenger')await dispatchChannelWorker();
  return NextResponse.json(result,{headers:noStore});
 }
 if(b.action==='close'){
  if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))throw new RequestError('Invalid request.');
  const rows=await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now()
    WHERE id=${b.id} AND business_id=${a.business.id} AND status IN ('pending','failed','cancelled') RETURNING id`;
  if(!rows.length)throw new RequestError('Request not found or currently sending.',409);
  return NextResponse.json({ok:true},{headers:noStore});
 }
 throw new RequestError('Unknown action.');
}catch(e){return apiError(e);}}
