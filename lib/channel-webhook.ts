import {createHmac,timingSafeEqual} from 'node:crypto';
import {db} from './db';
import {RequestError} from './request-security';
import {numericAsset,type ChannelProvider} from './channels';
import {messengerBookingReplyText} from './messenger-booking';

export function validMetaSignature(raw:Uint8Array,signature:string){
 const secret=process.env.META_FACEBOOK_APP_SECRET;
 if(!secret||secret.length<16||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const expected=createHmac('sha256',secret).update(raw).digest(),actual=Buffer.from(signature.slice(7),'hex');
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
type Incoming={provider:ChannelProvider;asset:string;parent?:string;sender:string;id:string;text:string;time:number;textOnly:boolean};
export function metaIncoming(payload:unknown):Incoming[]{
 if(!payload||typeof payload!=='object')throw new RequestError('Invalid Meta event.');
 const data=payload as any,result:Incoming[]=[];
 if(!Array.isArray(data.entry)||data.entry.length>100)throw new RequestError('Invalid Meta event batch.');
 for(const entry of data.entry){
  if(data.object==='whatsapp_business_account'){
   for(const change of Array.isArray(entry.changes)?entry.changes.slice(0,100):[]){
    if(change.field!=='messages')continue;
    const value=change.value;
    for(const message of Array.isArray(value?.messages)?value.messages.slice(0,100):[]){
     result.push({provider:'whatsapp',asset:String(value.metadata?.phone_number_id||''),parent:String(entry.id||''),sender:String(message.from||''),id:String(message.id||''),text:message.type==='text'&&typeof message.text?.body==='string'?message.text.body:'[Customer sent an attachment. Open WhatsApp to review it.]',textOnly:message.type==='text'&&typeof message.text?.body==='string',time:Number(message.timestamp)*1000});
    }
   }
  }else if(data.object==='page'||data.object==='instagram'){
   for(const event of Array.isArray(entry.messaging)?entry.messaging.slice(0,100):[]){
    if(!event.message||event.message.is_echo||event.message.is_deleted||String(event.recipient?.id)!==String(entry.id))continue;
    const text=(data.object==='page'&&!event.message.attachments?.length
      ?messengerBookingReplyText(event.message.quick_reply?.payload):undefined)??event.message.text;
    result.push({provider:data.object==='page'?'messenger':'instagram',asset:String(entry.id||''),sender:String(event.sender?.id||''),id:String(event.message.mid||''),text:typeof text==='string'?text:'[Customer sent an attachment. Open the connected channel to review it.]',textOnly:typeof text==='string'&&!event.message.attachments?.length,time:Number(event.timestamp)});
   }
  }
 }
 if(result.length>100)throw new RequestError('Meta event batch is too large.',413);
 return result.filter(event=>numericAsset(event.asset)&&(!event.parent||numericAsset(event.parent))&&/^\d{1,80}$/.test(event.sender)&&event.sender!==event.asset&&event.id.length>0&&event.id.length<=255&&Number.isFinite(event.time)&&event.time>Date.now()-7*86400000&&event.time<=Date.now()+300000&&event.text.trim()).map(event=>({...event,textOnly:event.textOnly&&event.text.length<=1600,text:event.text.trim().slice(0,1600)}));
}
export async function enqueueMetaPayload(payload:unknown){
 const events=metaIncoming(payload);if(!events.length)return 0;
 const batch=events.map((event,ordinal)=>({...event,ordinal,customer_at:new Date(event.time).toISOString()}));
 // One durable statement for the entire signed batch keeps webhook acknowledgement fast.
 const rows=await db()`WITH events AS (
   SELECT * FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS item(provider text,asset text,parent text,sender text,id text,text text,"textOnly" boolean,customer_at timestamptz,ordinal int)
  ), eligible AS (
   SELECT c.business_id,c.id AS channel_id,e.* FROM events e JOIN business_channels c ON c.provider=e.provider AND c.external_id=e.asset
    JOIN businesses b ON b.id=c.business_id JOIN owner_users u ON u.id=c.connected_owner_id
    JOIN business_memberships m ON m.owner_user_id=u.id AND m.business_id=b.id
   WHERE (e.parent IS NULL OR c.parent_id=e.parent) AND c.subscribed=true AND c.expires_at>now() AND e.customer_at>=c.connected_at
    AND b.active=true AND u.active=true AND m.role='owner' AND m.active=true
  ), conversation AS (
   INSERT INTO channel_conversations(business_id,channel_id,sender_id,last_customer_message_at)
   SELECT business_id,channel_id,sender,max(customer_at) FROM eligible GROUP BY business_id,channel_id,sender
   ON CONFLICT(channel_id,sender_id) DO UPDATE SET last_customer_message_at=GREATEST(channel_conversations.last_customer_message_at,EXCLUDED.last_customer_message_at)
   RETURNING business_id,session_id,channel_id,sender_id
  ) INSERT INTO channel_incoming(business_id,session_id,channel_id,external_message_id,content,text_only,customer_at)
   SELECT v.business_id,v.session_id,v.channel_id,e.id,e.text,e."textOnly",e.customer_at FROM eligible e JOIN conversation v ON v.channel_id=e.channel_id AND v.sender_id=e.sender ORDER BY e.customer_at,e.ordinal
   ON CONFLICT(channel_id,external_message_id) DO NOTHING RETURNING id`;
 return rows.length;
}
