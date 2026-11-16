import {createHash,randomUUID} from 'node:crypto';
import {db,type Business} from './db';
import {RequestError} from './request-security';
import {supportId} from './live-chat-model';
import {channelReadiness} from './channels';
import type {Evidence} from './conversation-answer';

type Delivery='web'|'messenger';
type AlertBusiness=Pick<Business,'id'|'brain_revision'|'stock_alerts_enabled'>;
export type PendingStockAlert={token:string;product:string;variant:string;language:'en'|'fil'};
function secret(){
 const key=process.env.ADMIN_SESSION_SECRET;
 if(!key||key.length<32)throw new Error('Missing session secret');
 return createHash('sha256').update('stock-alert:').update(key).digest();
}
export function stockAlertsAvailable(business:AlertBusiness){return business.stock_alerts_enabled===true;}
function text(value:unknown,max=120){return typeof value==='string'?value.trim().replace(/\s+/g,' ').slice(0,max):'';}
export const stockAlertTool={type:'function',name:'offer_stock_alert',
 description:'Offer one in-chat availability alert for a known item or requested variant. Use an exact product name from cited evidence. The customer must opt in separately.',
 strict:true,parameters:{type:'object',additionalProperties:false,required:['product','variant','evidence_id','language'],
 properties:{product:{type:'string'},variant:{type:'string'},evidence_id:{type:'string'},language:{type:'string',enum:['en','fil']}}}} as const;
export const stockAlertPolicy='For a known item with uncertain or unavailable stock, offer one availability alert when useful. Use offer_stock_alert to prepare it. The customer must opt in, and staff confirm availability before sending. Preserve the requested variant. Give no guaranteed date or reservation. Do not ask for contact information to save this alert.';

export async function offerStockAlert(business:Business,session:string,data:{product?:unknown;variant?:unknown;evidence_id?:unknown;language?:unknown},evidence:Evidence[],channel:Delivery='web'):Promise<PendingStockAlert>{
 if(!stockAlertsAvailable(business))throw new RequestError('Availability alerts are disabled.',409);
 const product=text(data.product),variant=text(data.variant),source=evidence.find(e=>e.id===data.evidence_id);
 if(!supportId.test(session)||product.length<2||!source||!source.text.toLocaleLowerCase().includes(product.toLocaleLowerCase()))
  throw new RequestError('Choose a product present in the approved business information.');
 const language=data.language==='fil'?'fil':'en';
 const {SignJWT}=await import('jose');
 const token=await new SignJWT({role:'stock_offer',businessId:business.id,session,product,variant,language,channel,revision:business.brain_revision??0})
  .setJti(randomUUID()).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('15m').sign(secret());
 return {token,product,variant,language};
}

export async function stockCancelToken(id:string,issuedAt=Math.floor(Date.now()/1000)){
 const {SignJWT}=await import('jose');
 return new SignJWT({role:'stock_cancel',requestId:id}).setProtectedHeader({alg:'HS256'}).setIssuedAt(issuedAt).setExpirationTime(issuedAt+31*86400).sign(secret());
}

export async function registerStockAlert(business:AlertBusiness,session:string,token:string,consent:unknown,channel:Delivery='web',channelId:string|null=null){
 if(!stockAlertsAvailable(business))throw new RequestError('Availability alerts are disabled.',409);
 if(consent!==true)throw new RequestError('Confirm that you want one alert in this chat.');
 let p;
 try{
  const {jwtVerify}=await import('jose');
  p=(await jwtVerify(token,secret(),{algorithms:['HS256']})).payload;
 }catch{throw new RequestError('This offer expired. Ask for a new alert.',409);}
 if(p.role!=='stock_offer'||p.businessId!==business.id||p.session!==session||p.channel!==channel||p.revision!==(business.brain_revision??0)||
    typeof p.jti!=='string'||!supportId.test(p.jti)||typeof p.product!=='string'||typeof p.variant!=='string')
  throw new RequestError('Invalid alert offer.',403);
 const sql=db();
 await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now()
  WHERE business_id=${business.id} AND session_id=${session} AND delivery_channel=${channel} AND expires_at<=now() AND status IN ('pending','failed','delivery_unknown')`;
 const [reused]=await sql`SELECT status FROM stock_alert_requests WHERE id=${p.jti} AND business_id=${business.id} AND session_id=${session}`;
 if(reused&&reused.status!=='pending')throw new RequestError('This offer was already used. Ask for a new alert.',409);
 await sql`INSERT INTO stock_alert_requests(id,business_id,session_id,product,variant,language,consent_version,delivery_channel,channel_id)
  SELECT ${p.jti}::uuid,b.id,${session}::uuid,${p.product},${p.variant},${p.language==='fil'?'fil':'en'},'stock-alert-chat-v2',${channel},${channelId}::uuid
  FROM (SELECT id FROM businesses WHERE id=${business.id} AND active AND stock_alerts_enabled AND brain_revision=${business.brain_revision??0} FOR SHARE) b
  WHERE (${channel}='web' OR EXISTS(SELECT 1 FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id
    WHERE v.business_id=b.id AND v.session_id=${session} AND c.id=${channelId} AND c.provider='messenger' AND c.subscribed))
  ON CONFLICT DO NOTHING`;
 const [row]=await sql`SELECT r.id,r.status,r.expires_at,r.product,r.variant,r.language FROM stock_alert_requests r
  JOIN businesses b ON b.id=r.business_id WHERE r.business_id=${business.id} AND r.session_id=${session} AND r.delivery_channel=${channel}
  AND r.product=${p.product} AND r.variant=${p.variant} AND r.status IN ('pending','sending','failed','delivery_unknown')
  AND b.brain_revision=${business.brain_revision??0} ORDER BY r.consent_at DESC LIMIT 1`;
 if(!row||row.status!=='pending'||new Date(row.expires_at).getTime()<=Date.now())throw new RequestError('This request is unavailable.',409);
 return {id:String(row.id),status:'pending' as const,product:String(row.product),variant:String(row.variant),
  language:row.language==='fil'?'fil' as const:'en' as const,
  expires_at:new Date(row.expires_at).toISOString(),cancel_token:await stockCancelToken(row.id)};
}

export async function cancelStockAlert(token:string){
 let p;
 try{
  const {jwtVerify}=await import('jose');
  p=(await jwtVerify(token,secret(),{algorithms:['HS256']})).payload;
 }catch{throw new RequestError('This cancellation link is invalid or expired.');}
 if(p.role!=='stock_cancel'||typeof p.requestId!=='string'||!supportId.test(p.requestId))throw new RequestError('Invalid cancellation link.');
 const rows=await db()`UPDATE stock_alert_requests SET status='cancelled',updated_at=now()
  WHERE id=${p.requestId} AND status IN ('pending','failed','cancelled') RETURNING id`;
 if(!rows.length)throw new RequestError('The request is unavailable or delivery has already started.',409);
 return {ok:true};
}

export async function saveMessengerStockOffer(business:Business,session:string,offer:PendingStockAlert){
 await db()`INSERT INTO stock_messenger_offers(business_id,session_id,token)
  SELECT v.business_id,v.session_id,${offer.token} FROM channel_conversations v
  JOIN (SELECT id FROM businesses WHERE id=${business.id} AND brain_revision=${business.brain_revision??0}
    AND stock_alerts_enabled FOR SHARE) b ON v.business_id=b.id
  JOIN business_channels c ON c.id=v.channel_id AND c.provider='messenger' AND c.subscribed
  WHERE v.business_id=${business.id} AND v.session_id=${session}
  ON CONFLICT(business_id,session_id) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at`;
}

export async function messengerStockConsent(business:AlertBusiness,session:string,channelId:string,content:string){
 const command=content.trim().toLowerCase().replace(/[.!]+$/,'');
 const sql=db();
 if(command==='cancel stock alerts'){
  const cancelled=await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now()
    WHERE business_id=${business.id} AND session_id=${session} AND channel_id=${channelId}
      AND delivery_channel='messenger' AND status IN ('pending','failed') RETURNING id`;
  return cancelled.length?'Your pending stock alerts in this chat were cancelled.':'There are no pending stock alerts in this chat.';
 }
 const fil=command==='abisuhan ako';
 if(command!=='notify me'&&!fil)return null;
 const [offer]=await sql`SELECT token FROM stock_messenger_offers
  WHERE business_id=${business.id} AND session_id=${session} AND expires_at>now()`;
 if(!offer)return null;
 try{
  const saved=await registerStockAlert(business,session,offer.token,true,'messenger',channelId);
  const item=saved.product+(saved.variant?' ('+saved.variant+')':'');
  return saved.language==='fil'
   ? 'Na-save ang isang alert para sa '+item+'. Kapag kinumpirma ng business ang stock, puwede silang mag-abiso rito habang bukas ang Messenger reply window. Para magkansela, i-reply ang Cancel stock alerts.'
   : 'One alert is saved for '+item+'. The business can send it here after confirming stock while the Messenger reply window is open. Reply Cancel stock alerts to cancel.';
 }catch(error){
  if(!(error instanceof RequestError))throw error;
  return fil?'Hindi na available ang alert offer. Puwede kang humiling ulit.':'This alert offer is unavailable. You can ask for a new one.';
 }
}

export async function sendStockAlert(business:Business,id:string,ownerId:string,confirmed:unknown){
 if(!stockAlertsAvailable(business))throw new RequestError('Enable availability alerts first.',409);
 if(confirmed!==true||!supportId.test(id))throw new RequestError('Confirm that this exact item or variant is available.');
 const sql=db();
 const [request]=await sql`SELECT product,variant,language,delivery_channel FROM stock_alert_requests
  WHERE id=${id} AND business_id=${business.id} AND status='pending' AND expires_at>now()`;
 if(!request||request.delivery_channel==='legacy_email')throw new RequestError('This chat alert is closed, expired, or already handled.',409);
 const item=request.product+(request.variant?' ('+request.variant+')':'');
 const message=request.language==='fil'
  ? 'Availability alert · Kinumpirma ng '+business.name+' na available muli ang '+item+'. I-message kami kung gusto mong magtanong o umorder.'
  : 'Availability alert · '+business.name+' confirmed '+item+' is available again. Reply here with questions or to ask about ordering.';
 const [result]=await sql`WITH workspace AS (
    SELECT id FROM businesses WHERE id=${business.id} AND active AND stock_alerts_enabled
      AND brain_revision=${business.brain_revision??0} FOR SHARE
  ), eligible AS (
    SELECT r.* FROM stock_alert_requests r JOIN workspace b ON b.id=r.business_id
    WHERE r.id=${id} AND r.status='pending' AND r.expires_at>now()
      AND EXISTS(SELECT 1 FROM business_memberships m JOIN owner_users u ON u.id=m.owner_user_id
        WHERE m.business_id=r.business_id AND m.owner_user_id=${ownerId} AND m.role='owner' AND m.active AND u.active AND NOT u.force_password_change)
      AND (r.delivery_channel='web' OR (r.delivery_channel='messenger' AND ${channelReadiness().messenger} AND EXISTS(
        SELECT 1 FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id
        WHERE v.business_id=r.business_id AND v.session_id=r.session_id AND c.id=r.channel_id AND c.provider='messenger'
          AND c.subscribed AND c.expires_at>now() AND v.last_customer_message_at>now()-interval '24 hours')))
    FOR UPDATE OF r
  ), posted AS (
    INSERT INTO messages(business_id,session_id,role,content)
    SELECT business_id,session_id,'staff',${message} FROM eligible RETURNING id,business_id,session_id
  ), delivery AS (
    INSERT INTO channel_outgoing(business_id,session_id,message_id,content)
    SELECT p.business_id,p.session_id,p.id,${message} FROM posted p,eligible e WHERE e.delivery_channel='messenger' RETURNING id
  )
  UPDATE stock_alert_requests r SET status=CASE WHEN e.delivery_channel='web' THEN 'submitted' ELSE 'sending' END,
    outgoing_id=(SELECT id FROM delivery), confirmed_by=${ownerId}, claimed_at=now(),updated_at=now()
  FROM eligible e,posted p WHERE r.id=e.id RETURNING r.status,r.delivery_channel`;
 if(!result)throw new RequestError(request.delivery_channel==='messenger'
  ?'The reply window is closed, channel access changed, or this alert was already handled.'
  :'The alert is no longer eligible. Refresh the requests.',409);
 return {status:result.status==='submitted'?'posted':'queued',channel:result.delivery_channel};
}
