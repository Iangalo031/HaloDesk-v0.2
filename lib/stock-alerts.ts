import {createHash,randomUUID} from 'node:crypto';
import {db,type Business} from './db';
import {RequestError} from './request-security';
import type {Evidence} from './conversation-answer';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function secret(){const key=process.env.ADMIN_SESSION_SECRET;if(!key||key.length<32)throw new Error('Missing session secret');return createHash('sha256').update('stock-alert:').update(key).digest();}
export function alertBase(){try{const u=new URL(process.env.HALODESK_BASE_URL||'');if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/')return u.origin;}catch{}return null;}
export function stockMailConfigured(){return !!(process.env.RESEND_API_KEY&&process.env.NOTIFY_FROM_EMAIL&&alertBase());}
export function stockAlertsAvailable(business:Business){return business.stock_alerts_enabled===true&&stockMailConfigured();}
function text(v:unknown,max=120){return typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,max):'';}
export const stockAlertTool={type:'function',name:'offer_stock_alert',description:'Display an optional email availability-alert form for a known relevant product when stock is unavailable or uncertain, or the customer asks to be notified. This DOES NOT subscribe or send anything. Use an exact product name from cited evidence, preserve requested size/color/model in variant. Do not offer for unrelated products or services. Never promise automatic stock monitoring or a date.',strict:true,parameters:{type:'object',additionalProperties:false,required:['product','variant','evidence_id','language'],properties:{product:{type:'string'},variant:{type:'string'},evidence_id:{type:'string'},language:{type:'string',enum:['en','fil']}}}} as const;
export const stockAlertPolicy=`Availability alerts are enabled for this business. For a relevant product with unavailable or uncertain stock, offer ONE optional email alert and use offer_stock_alert to display its form. Only offer when useful; do not repeat after the customer declines. Distinguish sold out, unknown availability, and an item the business does not sell. Never invent that a product is sold here. Preserve the exact requested variant, size, color or model. You may suggest one suitable known alternative without claiming it is in stock. The customer enters their own email and explicitly consents in the form; do not ask them to post their email in chat. An offer is not a saved request. Only the form response can confirm registration. Staff manually confirm availability and send the one-time email within 30 days; no automated inventory monitor, reserved stock, guaranteed replenishment date, or priority access. Never send emails yourself.`;
export type PendingStockAlert={token:string;product:string;variant:string;language:'en'|'fil'};
export async function offerStockAlert(business:Business,session:string,data:any,evidence:Evidence[]):Promise<PendingStockAlert>{
 if(!stockAlertsAvailable(business))throw new RequestError('Availability alerts are not enabled.',409);
 const product=text(data.product),variant=text(data.variant),source=evidence.find(e=>e.id===data.evidence_id);
 if(!uuid.test(session)||product.length<2||!source||!source.text.toLocaleLowerCase().includes(product.toLocaleLowerCase()))throw new RequestError('Choose a product present in the approved business information.');
 const language=data.language==='fil'?'fil':'en';
 const {SignJWT}=await import('jose');
 const token=await new SignJWT({role:'stock_offer',businessId:business.id,session,product,variant,language}).setJti(randomUUID()).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('15m').sign(secret());
 return {token,product,variant,language};
}
export async function stockCancelToken(id:string,issuedAt=Math.floor(Date.now()/1000)){
 const {SignJWT}=await import('jose');
 return new SignJWT({role:'stock_cancel',requestId:id}).setProtectedHeader({alg:'HS256'}).setIssuedAt(issuedAt).setExpirationTime(issuedAt+31*86400).sign(secret());
}
export async function registerStockAlert(business:Business,session:string,token:string,emailValue:unknown,consent:unknown){
 if(!stockAlertsAvailable(business))throw new RequestError('Availability alerts are not enabled.',409);
 if(consent!==true)throw new RequestError('Confirm that you want this one-time email alert.');
 const email=text(emailValue,255).toLowerCase();
 if(email.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))throw new RequestError('Enter a valid email address.');
 let p;
 try{
  const {jwtVerify}=await import('jose');
  p=(await jwtVerify(token,secret(),{algorithms:['HS256']})).payload;
 }catch{throw new RequestError('This offer expired. Ask for a new alert form.',409);}
 if(p.role!=='stock_offer'||p.businessId!==business.id||p.session!==session||typeof p.jti!=='string'||!uuid.test(p.jti)||typeof p.product!=='string'||typeof p.variant!=='string')throw new RequestError('Invalid alert offer.',403);
 const sql=db();
 // Expired requests cannot be sent; a fresh explicit consent may create a new request.
 await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now() WHERE business_id=${business.id} AND session_id=${session} AND expires_at<=now() AND status IN ('pending','failed','delivery_unknown')`;
 const reused=await sql`SELECT email,status FROM stock_alert_requests WHERE id=${p.jti} AND business_id=${business.id} AND session_id=${session}`;
 if(reused.length&&(reused[0].email!==email||reused[0].status!=='pending'))throw new RequestError('This offer was already used. Ask for a new form.',409);
 // Repeated clicks cannot change the original consent, product or recipient.
 await sql`INSERT INTO stock_alert_requests(id,business_id,session_id,product,variant,email,language)
 VALUES(${p.jti},${business.id},${session},${p.product},${p.variant},${email},${p.language==='fil'?'fil':'en'}) ON CONFLICT DO NOTHING`;
 const rows=await sql`SELECT id,status,expires_at FROM stock_alert_requests WHERE business_id=${business.id} AND session_id=${session} AND product=${p.product} AND variant=${p.variant} AND email=${email} AND status IN ('pending','sending','failed','delivery_unknown') ORDER BY consent_at DESC LIMIT 1`;
 if(!rows.length)throw new RequestError('This offer was already used. Ask for a new form.',409);
 if(rows[0].status!=='pending'||new Date(rows[0].expires_at).getTime()<=Date.now())throw new RequestError('This request is already closed or expired.',409);
 return {id:rows[0].id,status:'pending',cancel_token:await stockCancelToken(rows[0].id),expires_at:rows[0].expires_at};
}
export async function cancelStockAlert(token:string){
 let p;
 try{
  const {jwtVerify}=await import('jose');
  p=(await jwtVerify(token,secret(),{algorithms:['HS256']})).payload;
 }catch{throw new RequestError('This cancellation link is invalid or expired.',400);}
 if(p.role!=='stock_cancel'||typeof p.requestId!=='string'||!uuid.test(p.requestId))throw new RequestError('Invalid cancellation link.');
 const sql=db();const rows=await sql`UPDATE stock_alert_requests SET status='cancelled',updated_at=now() WHERE id=${p.requestId} AND status!='sending' RETURNING id`;
 if(!rows.length)throw new RequestError('The request is unavailable or a notification is currently being sent.',409);
 return {ok:true};
}
export async function sendStockAlert(business:Business,id:string,ownerId:string,confirmed:unknown){
 if(!stockAlertsAvailable(business))throw new RequestError('Enable availability alerts and configure email delivery first.',409);
 if(confirmed!==true||!uuid.test(id))throw new RequestError('Confirm that this exact item and variant are currently available.');
 const sql=db();
 const rows=await sql`UPDATE stock_alert_requests SET status='sending',claimed_at=now(),updated_at=now(),confirmed_by=${ownerId}
 WHERE id=${id} AND business_id=${business.id} AND status IN ('pending','failed') AND expires_at>now() RETURNING *`;
 if(!rows.length)throw new RequestError('This request is closed, expired, or already being sent.',409);
 const row=rows[0];
 let status='delivery_unknown',providerId:string|null=null,errorCode:string|null=null;
 try{
  const cancel=alertBase()+'/stock-alerts/cancel?token='+encodeURIComponent(await stockCancelToken(id,Math.floor(new Date(row.consent_at).getTime()/1000)));
  const item=row.product+(row.variant?' — '+row.variant:'');
  const message=row.language==='fil'?`${business.name}: Kinumpirma ng staff na available na ang ${item}.\n\nMaaari mong kontakin ang negosyo para bumili. Hindi ito reservation; maaaring magbago ang stock. Isang beses lang ang alert na ito na hiniling mo.\n\nContact: ${alertBase()}/b/${encodeURIComponent(business.slug)}\n\nCancel: ${cancel}`:`${business.name}: Staff confirmed that ${item} is available.\n\nContact the business to purchase. This is not a reservation; availability can change. This is the one-time alert you requested.\n\nContact: ${alertBase()}/b/${encodeURIComponent(business.slug)}\n\nCancel: ${cancel}`;
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`halodesk-stock-${id}`},body:JSON.stringify({from:process.env.NOTIFY_FROM_EMAIL,to:[row.email],subject:`Availability update — ${business.name}`,text:message}),signal:AbortSignal.timeout(9000)});
  if(response.ok){const data=await response.json();if(typeof data.id==='string'){status='submitted';providerId=data.id;}else errorCode='MISSING_PROVIDER_ID';}
  else {status=response.status>=400&&response.status<500?'failed':'delivery_unknown';errorCode=`HTTP_${response.status}`;}
 }catch{errorCode='DELIVERY_UNCONFIRMED';}
 // Unknown/abandoned sends are never auto-retried; owner must inspect provider logs.
 await sql`UPDATE stock_alert_requests SET status=${status},provider_id=${providerId},error_code=${errorCode},updated_at=now() WHERE id=${id} AND business_id=${business.id} AND status='sending'`;
 return {status,provider_id:providerId};
}
