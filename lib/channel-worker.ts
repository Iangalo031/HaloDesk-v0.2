import {randomUUID,createHmac} from 'node:crypto';
import {db} from './db';
import {channelReadiness,channelTokenContext,type ChannelProvider} from './channels';
import {facebookConfig} from './facebook/config';
import {openFacebookToken} from './facebook/token-crypto';
import {chatResponse} from './chat-response';
import {messagePresentation} from './chat-message';
import {splitMessageMedia} from './product-media';
import {RequestError} from './request-security';
import {messengerStockConsent} from './stock-alerts';
import {messengerBookingButtons} from './messenger-booking';
import {messengerPhotoTemplate} from './messenger-replies';

export async function dispatchChannelWorker(){
 if(!channelReadiness().configured)return;
 const config=facebookConfig();if(!config.origin.startsWith('https:'))return;
 try{
  const response=await fetch(config.origin+'/.netlify/functions/channel-messages',{method:'POST',headers:{Authorization:'Bearer '+process.env.REMINDER_CRON_SECRET},redirect:'error',signal:AbortSignal.timeout(2500),cache:'no-store'});
  if(!response.ok)console.warn('[HaloDesk channel dispatch]',{status:response.status});
 }catch{console.warn('[HaloDesk channel dispatch] Background invocation did not acknowledge.');}
}
export function channelText(content:string,provider:ChannelProvider,deliveredLinks?:ReadonlySet<string>){
 const saved=splitMessageMedia(content);
 const plain=(text:string)=>text.replace(/\*\*([^*\n]+)\*\*/g,'$1');
 const spans=(items:{text:string;url?:string}[])=>items.map(span=>span.url&&!deliveredLinks?.has(span.url)?`${plain(span.text)} (${span.url})`:plain(span.text)).join('');
 let text=messagePresentation(saved.text).blocks.map(block=>block.kind==='paragraph'?spans(block.spans):block.items.map((item,index)=>(block.ordered?`${block.start+index}. `:'• ')+spans(item)).join('\n')).join('\n\n');
 for(const card of [...saved.cards,...saved.galleries]){
  if(!deliveredLinks?.has(card.url)&&!text.includes(card.url))text+='\n'+card.name+': '+card.url;
 }
 const limit=provider==='instagram'?1000:provider==='messenger'?2000:4000;
 if(text.length>limit){const boundary=text.lastIndexOf('\n',limit-40);text=text.slice(0,boundary>limit/2?boundary:limit-2)+'…';}
 return text.trim();
}
async function recordIncoming(event:any){
 await db()`INSERT INTO messages(business_id,session_id,role,content,channel_event_id) VALUES(${event.business_id},${event.session_id},'user',${event.content},${event.id}) ON CONFLICT(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL DO NOTHING`;
}
async function processIncoming(event:any,notifications:Promise<void>[]){
 const sql=db(),started=Date.now();
 let provider:string|undefined;
 try{
  const [channel]=await sql`SELECT c.*,b.slug,b.active,b.brain_revision,b.brain_changed_at,b.stock_alerts_enabled,
    u.active AS owner_active,m.active AS member_active,v.last_customer_message_at,ctrl.mode AS chat_mode
    FROM business_channels c JOIN businesses b ON b.id=c.business_id JOIN owner_users u ON u.id=c.connected_owner_id
    JOIN business_memberships m ON m.business_id=b.id AND m.owner_user_id=u.id AND m.role='owner'
    JOIN channel_conversations v ON v.channel_id=c.id AND v.session_id=${event.session_id}
    LEFT JOIN chat_controls ctrl ON ctrl.business_id=b.id AND ctrl.session_id=v.session_id
    WHERE c.id=${event.channel_id} AND c.business_id=${event.business_id}`;
  if(!channel)throw new RequestError('Channel disconnected.',409);
  provider=channel.provider;
  const beforeKnowledgeChange=new Date(event.customer_at)<new Date(channel.brain_changed_at);
  if(!channel.auto_reply||!channel.subscribed||!channel.active||!channel.owner_active||!channel.member_active||new Date(channel.expires_at)<=new Date()||!event.text_only||new Date(channel.last_customer_message_at).getTime()<=Date.now()-86400000||new Date(event.customer_at).getTime()<=Date.now()-86400000||beforeKnowledgeChange){
   await recordIncoming(event);
   if(!event.text_only&&!beforeKnowledgeChange)await sql`INSERT INTO chat_controls(business_id,session_id,mode) VALUES(${event.business_id},${event.session_id},'human') ON CONFLICT(business_id,session_id) DO UPDATE SET mode='human',updated_at=now()`;
  }else{
   const confirmation=channel.provider==='messenger'&&channel.chat_mode!=='human'?await messengerStockConsent({
     id:channel.business_id,brain_revision:channel.brain_revision,stock_alerts_enabled:channel.stock_alerts_enabled,
   },event.session_id,channel.id,event.content):null;
   if(confirmation){
    await recordIncoming(event);
    await sql`INSERT INTO messages(business_id,session_id,role,content,channel_event_id)
     SELECT id,${event.session_id}::uuid,'assistant',${confirmation},${event.id}::uuid
     FROM (SELECT id FROM businesses WHERE id=${event.business_id}
       AND brain_revision=${channel.brain_revision} FOR SHARE) current_business
     ON CONFLICT(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL DO NOTHING`;
   }else{
    const response=await chatResponse(new Request(facebookConfig().origin+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:channel.slug,session_id:event.session_id,message:event.content})}),{
     eventId:event.id,provider:channel.provider,source:`${event.business_id}:${event.session_id}`,
     trackNotification:task=>notifications.push(task),
    });
    if(!response.ok){const body=await response.json();throw new RequestError(response.status===429?'AI allowance or request limit reached. Staff can reply from the inbox.':response.status===409?'A conversation change prevented this reply. Review the inbox.':'AI reply failed. Review the business setup and inbox.',response.status,typeof body.code==='string'?body.code:'CHANNEL_AI_ERROR');}
   }
   const [assistant]=await sql`SELECT id,content FROM messages WHERE business_id=${event.business_id} AND session_id=${event.session_id} AND channel_event_id=${event.id} AND role='assistant'`;
   if(assistant){const text=channelText(String(assistant.content),channel.provider);if(text)await sql`INSERT INTO channel_outgoing(business_id,session_id,message_id,content) VALUES(${event.business_id},${event.session_id},${assistant.id},${text}) ON CONFLICT(message_id) DO NOTHING`;}
  }
  await sql`UPDATE channel_incoming SET status='processed',error='' WHERE id=${event.id} AND status='processing'`;
  if(provider==='messenger')console.info('[HaloDesk Messenger timing]',{stage:'reply',reference:event.id,
    queueMs:Math.max(0,started-new Date(event.received_at).getTime()),replyMs:Date.now()-started});
 }catch(error){
  await recordIncoming(event);
  const retry=event.attempts<3&&(!(error instanceof RequestError)||error.status>=500||error.status===409);
  await sql`UPDATE channel_incoming SET status=${retry?'queued':'failed'},available_at=now()+interval '1 minute',error=${error instanceof RequestError?error.message:'AI processing failed. Review the inbox.'} WHERE id=${event.id} AND status='processing'`;
 }
}

type MetaSendResult={status:'sent';id:string}|{status:'delivery_unknown'|'failed';error:string;code?:number};
async function postChannelMessage(url:URL,token:string,payload:object):Promise<MetaSendResult>{
 let response:Response;
 try{response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(12000),cache:'no-store'});}catch{
  return {status:'delivery_unknown',error:'Delivery was not confirmed. Check the native channel before sending again.'};
 }
 let result:any;
 try{const raw=await response.text();if(raw.length>64000)throw Error();result=JSON.parse(raw);}catch{
  return {status:'delivery_unknown',error:'Meta returned no readable delivery acknowledgement. Check the native channel.'};
 }
 const id=result?.message_id||result?.messages?.[0]?.id;
 if(response.ok&&typeof id==='string'&&id)return {status:'sent',id:id.slice(0,255)};
 const code=Number(result?.error?.code);
 if(response.ok||response.status>=500||!Number.isInteger(code))
  return {status:'delivery_unknown',error:'Meta did not confirm delivery. Check the native channel before sending again.'};
 return {status:'failed',code,error:code===190?'Channel access expired. Reconnect the account.':'Meta rejected the message. Check channel access and the customer reply window.'};
}

async function sendOutgoing(item:any){
 const sql=db();
 const [target]=await sql`SELECT c.*,b.active,b.brain_changed_at,v.sender_id,v.last_customer_message_at,u.active AS owner_active,m.active AS member_active,ctrl.mode AS chat_mode,
  n.role,n.created_at AS message_at,n.content AS stored_content,n.channel_event_id,review.id AS review_id,review.language AS review_language
  FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id AND c.business_id=v.business_id
  JOIN businesses b ON b.id=v.business_id JOIN owner_users u ON u.id=c.connected_owner_id
  JOIN business_memberships m ON m.business_id=b.id AND m.owner_user_id=u.id AND m.role='owner'
  JOIN messages n ON n.id=${item.message_id} AND n.business_id=v.business_id AND n.session_id=v.session_id
  LEFT JOIN chat_controls ctrl ON ctrl.business_id=v.business_id AND ctrl.session_id=v.session_id
  LEFT JOIN messenger_booking_reviews review ON review.business_id=v.business_id AND review.session_id=v.session_id
    AND review.offer_event_id=n.channel_event_id AND review.status='pending' AND review.expires_at>now()
  WHERE v.business_id=${item.business_id} AND v.session_id=${item.session_id}`;
 const eligible=target&&target.active&&target.owner_active&&target.member_active&&target.subscribed&&new Date(target.expires_at)>new Date()&&
  new Date(target.last_customer_message_at).getTime()>Date.now()-86400000&&
  (target.role!=='assistant'||target.auto_reply&&target.chat_mode!=='human'&&new Date(target.message_at)>=new Date(target.brain_changed_at));
 if(!eligible){
  await sql`UPDATE channel_outgoing SET status='failed',error='Channel access, reply setting, takeover, or 24-hour reply window changed.' WHERE id=${item.id}`;return;
 }
 let token:string;
 try{token=openFacebookToken(target.token_encrypted,channelTokenContext(target.business_id,target.provider,target.external_id));}catch{await sql`UPDATE channel_outgoing SET status='failed',error='Reconnect this channel to renew access.' WHERE id=${item.id}`;return;}
 const config=facebookConfig(),url=new URL(`https://graph.facebook.com/${config.version}/${target.external_id}/messages`);
 url.searchParams.set('appsecret_proof',createHmac('sha256',config.appSecret).update(token).digest('hex'));
 const messenger=target.provider==='messenger',recipient={id:target.sender_id},started=Date.now();
 const buttons=messenger&&target.role==='assistant'&&target.review_id
  ?messengerBookingButtons(target.review_id,target.review_language==='fil'?'fil':'en'):null;
 const channelEnvelope={recipient,...(messenger?{messaging_type:'RESPONSE'}:{})};
 const stored=String(target.stored_content);
 const media=messenger&&target.role==='assistant'?messengerPhotoTemplate(stored):null;
 const galleryFirst=!!media&&!buttons&&splitMessageMedia(stored).galleries.length>0;
 const replyWindowOpen=()=>new Date(target.last_customer_message_at).getTime()>Date.now()-86400000&&new Date(target.expires_at)>new Date();
 let galleryOutcome:MetaSendResult|undefined;
 let content=String(item.content);
 if(media&&galleryFirst&&replyWindowOpen()){
  await sql`UPDATE channel_outgoing SET media_status='sending' WHERE id=${item.id} AND status='sending'`;
  galleryOutcome=await postChannelMessage(url,token,{...channelEnvelope,message:media});
  const photoMessageId=galleryOutcome.status==='sent'?galleryOutcome.id:null;
  await sql`UPDATE channel_outgoing SET media_status=${galleryOutcome.status},provider_message_id=${photoMessageId}
    WHERE id=${item.id} AND status='sending'`;
  if(photoMessageId){
   const delivered=new Set(media.attachment.payload.elements.flatMap(element=>element.buttons.map(button=>button.url)));
   content=channelText(stored,'messenger',delivered);
  }
 }
 const text={text:content};
 const payload=target.provider==='whatsapp'?{messaging_product:'whatsapp',recipient_type:'individual',to:target.sender_id,type:'text',text:{body:item.content}}:
  {...channelEnvelope,message:buttons?{...text,quick_replies:buttons}:text};
 let result:MetaSendResult;
 if(!content&&galleryOutcome?.status==='sent')result=galleryOutcome;
 else if(!replyWindowOpen())result={status:'failed',error:'The channel reply window or access expired.'};
 else result=await postChannelMessage(url,token,payload);
 if(buttons&&result.status==='failed'&&result.code===100)result=await postChannelMessage(url,token,{...channelEnvelope,message:text});
 if(result.status!=='sent'){
  await sql`UPDATE channel_outgoing SET status=${result.status},error=${result.error} WHERE id=${item.id}`;
  return;
 }
 const mediaStatus=galleryOutcome?.status??(media&&!galleryFirst?'sending':null);
 await sql`UPDATE channel_outgoing SET status='sent',provider_message_id=${result.id},sent_at=now(),error='',media_status=${mediaStatus} WHERE id=${item.id}`;
 if(messenger)console.info('[HaloDesk Messenger timing]',{stage:'delivery',reference:target.channel_event_id??item.id,
  sendQueueMs:Math.max(0,started-new Date(item.created_at).getTime()),sendMs:Date.now()-started});
 if(media&&!galleryFirst){
  // Link fallback already reached the customer. Record the optional media's
  // separate outcome so a template error never causes a duplicate text.
  const outcome=replyWindowOpen()
    ?await postChannelMessage(url,token,{...channelEnvelope,message:media}):{status:'failed'};
  await sql`UPDATE channel_outgoing SET media_status=${outcome.status} WHERE id=${item.id} AND media_status='sending'`;
 }
}

export async function runChannelWorker(){
 if(!channelReadiness().configured)return {processed:0};
 const sql=db(),token=randomUUID();
 let slot:number|undefined;
 for(const id of [1,2,3]){
  const lease=await sql`INSERT INTO channel_worker_lease(id,token,expires_at) VALUES(${id},${token},now()+interval '8 minutes')
    ON CONFLICT(id) DO UPDATE SET token=EXCLUDED.token,expires_at=EXCLUDED.expires_at
    WHERE channel_worker_lease.expires_at<now() RETURNING id`;
  if(lease.length){slot=id;break;}
 }
 if(slot===undefined)return {processed:0};
 let processed=0;const deadline=Date.now()+240000;
 const notifications:Promise<void>[]=[];
 try{
  if(slot===1){
   await sql`WITH expired_alerts AS (
     DELETE FROM stock_messenger_offers WHERE expires_at<=now()
    ), expired_reviews AS (
     DELETE FROM messenger_booking_reviews WHERE expires_at<=now()
    ), interrupted_text AS (
     UPDATE channel_outgoing SET status='delivery_unknown',error='Sending was interrupted. Check the native channel before sending again.',
       media_status=CASE WHEN media_status='sending' THEN 'delivery_unknown' ELSE media_status END
     WHERE status='sending' AND COALESCE(send_started_at,created_at)<now()-interval '9 minutes'
    ), interrupted_media AS (
     UPDATE channel_outgoing SET media_status='delivery_unknown'
     WHERE status='sent' AND media_status='sending' AND sent_at<now()-interval '9 minutes'
    ) UPDATE channel_incoming SET status=CASE WHEN attempts<3 THEN 'queued' ELSE 'failed' END,
     error='Processing was interrupted. Review the inbox.' WHERE status='processing' AND started_at<now()-interval '9 minutes'`;
  }
  for(let count=0;count<20&&Date.now()<deadline;count++){
   const outgoing=await sql`UPDATE channel_outgoing SET status='sending',send_started_at=now() WHERE id=(
     SELECT candidate.id FROM channel_outgoing candidate WHERE candidate.status='queued'
     AND NOT EXISTS(SELECT 1 FROM channel_outgoing earlier WHERE earlier.business_id=candidate.business_id AND earlier.session_id=candidate.session_id
       AND (earlier.status IN ('queued','sending') OR earlier.media_status='sending')
       AND (earlier.created_at,earlier.id)<(candidate.created_at,candidate.id))
     ORDER BY candidate.created_at,candidate.id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`;
   if(outgoing.length){await sendOutgoing(outgoing[0]);processed++;continue;}
   const incoming=await sql`UPDATE channel_incoming SET status='processing',attempts=attempts+1,started_at=now() WHERE id=(SELECT i.id FROM channel_incoming i WHERE i.status='queued' AND i.available_at<=now()
     AND NOT EXISTS(SELECT 1 FROM channel_incoming earlier WHERE earlier.business_id=i.business_id AND earlier.session_id=i.session_id AND earlier.status IN ('queued','processing') AND earlier.queue_order<i.queue_order)
     ORDER BY i.queue_order LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`;
   if(!incoming.length)break;
   await processIncoming(incoming[0],notifications);processed++;
  }
 }finally{
  await sql`DELETE FROM channel_worker_lease WHERE id=${slot} AND token=${token}`;
  await Promise.allSettled(notifications);
 }
 return {processed};
}

export async function queueChannelStaffReply(businessId:string,sessionId:string,content:string){
 const sql=db();
 const existing=await sql`SELECT c.id,c.provider,c.expires_at,c.subscribed,v.last_customer_message_at FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id AND c.business_id=v.business_id WHERE v.business_id=${businessId} AND v.session_id=${sessionId}`;
 if(!existing.length)return false;
 if(!channelReadiness().configured)throw new RequestError('Channel messaging is paused on this installation.',503);
 if(existing[0].provider==='instagram'&&content.length>1000)throw new RequestError('Instagram replies support up to 1,000 characters. Shorten this reply before sending.');
 const rows=await sql`WITH eligible AS (
   SELECT v.* FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id WHERE v.business_id=${businessId} AND v.session_id=${sessionId}
    AND c.subscribed=true AND c.expires_at>now() AND v.last_customer_message_at>now()-interval '24 hours' FOR UPDATE OF v
  ), takeover AS (
   INSERT INTO chat_controls(business_id,session_id,mode) SELECT business_id,session_id,'human' FROM eligible ON CONFLICT(business_id,session_id) DO UPDATE SET mode='human',updated_at=now()
  ), message AS (
   INSERT INTO messages(business_id,session_id,role,content) SELECT business_id,session_id,'staff',${content} FROM eligible RETURNING id,business_id,session_id
  ) INSERT INTO channel_outgoing(business_id,session_id,message_id,content) SELECT business_id,session_id,id,${content} FROM message RETURNING id`;
 if(!rows.length)throw new RequestError('Reconnect this channel or reply in its native app: the 24-hour reply window may have expired.',409);
 await dispatchChannelWorker();return true;
}
