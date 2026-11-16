import {customerLiveChat} from './live-chat';
import {isAgentRequest} from './live-chat-model';
import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import {randomUUID} from 'node:crypto';
import {reserveConversation} from '@/lib/usage';
import {bookingIntent,confirmedBooking} from '@/lib/booking-confirmation';
import {boundedJson,sourceKey,hashToken,isSameOrigin,RequestError} from '@/lib/request-security';
import {validateImport} from '@/lib/import-draft';
import {verifiedFacts} from '@/lib/verified-facts';
import {apiError} from '@/lib/api-errors';
import {messageLink,messageForConversation} from '@/lib/chat-message';
import {storeMessageMedia,splitMessageMedia} from '@/lib/product-media';
import type {PreviewProduct} from '@/lib/preview-catalog';
import {readSyncedBusinessData} from '@/lib/business-sync';
import {attachCatalogGalleries} from '@/lib/catalog-gallery-server';
import {productMediaIntegrity} from '@/lib/product-media-integrity';

import {websitePassages} from '@/lib/website-knowledge';
import {conversationEvidence,conversationGalleries,conversationFormat,parseConversationResponse,renderConversation,answerTrace,withProductSelection} from '@/lib/conversation-answer';
import {buildReceptionistInstructions,clinicConversationFormat,clinicDecision,clinicReferral,clinicRoutingInstructions,receptionistPolicyVersion} from '@/lib/receptionist-policy';
import {profileForCategory} from '@/lib/receptionist-style';
import { DateTime } from 'luxon';
import { db, findBusiness, getServices } from '@/lib/db';
import { availableSlots, createBooking } from '@/lib/booking';
import { modelForTier } from '@/lib/ai-model';
import {stockAlertsAvailable,stockAlertTool,stockAlertPolicy,offerStockAlert,saveMessengerStockOffer,type PendingStockAlert} from '@/lib/stock-alerts';
import { notifyFirstConversation } from '@/lib/owner-notifications';

const maxMessage = 1600;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const bookingTools: OpenAI.Responses.Tool[] = [
  {type:'function',name:'get_available_slots',description:'Get ACTUAL bookable times for an existing service on a date in business local time. Use before offering or promising a time.',strict:true,parameters:{type:'object',properties:{service_name:{type:'string'},date:{type:'string',description:'YYYY-MM-DD in business local timezone'},staff_name:{type:['string','null'],description:'Optional named staff member; null means any eligible staff.'}},required:['service_name','date','staff_name'],additionalProperties:false}},
  {type:'function',name:'create_appointment',description:'Prepare an appointment review after the customer agrees to the service, date and time and provides their name and phone. The review requires the customer to press Confirm booking before the server can create an appointment.',strict:true,parameters:{type:'object',properties:{service_name:{type:'string'},date:{type:'string',description:'YYYY-MM-DD'},start_time:{type:'string',description:'24-hour HH:mm in business local time'},customer_name:{type:'string'},customer_phone:{type:'string'},customer_email:{type:['string','null']},staff_name:{type:['string','null']}},required:['service_name','date','start_time','customer_name','customer_phone','customer_email','staff_name'],additionalProperties:false}}
];

export type ChannelChatContext={eventId:string;source:string;provider?:'messenger'|'instagram'|'whatsapp'};

/** Only the signed-webhook worker supplies transport context; public HTTP input cannot select it. */
export async function chatResponse(req: Request,channel?:ChannelChatContext){
  let lease:{business:string;session:string;token:string}|null=null;
  try{
    if(!channel&&!isSameOrigin(req))throw new RequestError('Invalid origin.',403);
    const body=await boundedJson(req,12_000);
    const slug=typeof body.slug==='string'?body.slug:'';
    const message=typeof body.message==='string'?body.message.trim():'';
    const session=typeof body.session_id==='string'?body.session_id:'';
    if(!/^[a-z0-9-]{1,65}$/.test(slug)||!uuidPattern.test(session)||!message||message.length>maxMessage)
      return NextResponse.json({error:'Invalid message, business or session.'},{status:400});
    const business=await findBusiness(slug);
    if(!business) return NextResponse.json({error:'Business not available.'},{status:404});
    const services=await getServices(business.id);
    const sql=db();
    const external=await sql`SELECT 1 FROM channel_conversations WHERE business_id=${business.id} AND session_id=${session} UNION ALL SELECT 1 FROM messages WHERE business_id=${business.id} AND session_id=${session} AND channel_event_id IS NOT NULL LIMIT 1`;
    if(!channel&&external.length)throw new RequestError('Use the connected customer channel for this conversation.',403);
    if(channel){
      const event=await sql`SELECT 1 FROM channel_incoming i JOIN business_channels c ON c.id=i.channel_id WHERE i.id=${channel.eventId} AND i.business_id=${business.id} AND i.session_id=${session} AND i.status='processing' AND c.auto_reply=true AND c.subscribed=true AND c.expires_at>now()`;
      if(!event.length)throw new RequestError('This channel message is no longer eligible for an AI reply.',409);
    }
    const leaseToken=randomUUID();
    const lock=await sql`INSERT INTO chat_leases(business_id,session_id,lease_token,expires_at) VALUES(${business.id},${session},${leaseToken},now()+interval '150 seconds')
     ON CONFLICT(business_id,session_id) DO UPDATE SET lease_token=EXCLUDED.lease_token,expires_at=EXCLUDED.expires_at WHERE chat_leases.expires_at<now() RETURNING session_id`;
    if(!lock.length)throw new RequestError('A reply is already in progress. Please wait.',409);
    lease={business:business.id,session,token:leaseToken};
    // Persistent per-business and per-source limits. Also set provider spending caps + WAF at launch.
    const sourceHash=channel?hashToken(channel.source):sourceKey(req);
    const key=`ip:${sourceHash}`;
    const counts=await sql`INSERT INTO rate_limits(key,bucket,hits) VALUES (${key},date_trunc('minute',now()),1)
      ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`;
    if(Number(counts[0].hits)>20) return NextResponse.json({error:'Too many requests. Try again shortly.'},{status:429});
    if(channel){
      const cached=await sql`SELECT content FROM messages WHERE business_id=${business.id} AND session_id=${session} AND channel_event_id=${channel.eventId} AND role='assistant'`;
      if(cached.length){const saved=splitMessageMedia(String(cached[0].content));return NextResponse.json({reply:saved.text,product_cards:saved.cards,gallery_cards:saved.galleries,mode:'ai'});}
    }
    const saveUser=()=>channel?sql`INSERT INTO messages(business_id,session_id,role,content,channel_event_id) VALUES(${business.id},${session},'user',${message},${channel.eventId}) ON CONFLICT(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL DO NOTHING`:sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'user',${message})`;
    const controls=await sql`SELECT mode FROM chat_controls WHERE business_id=${business.id} AND session_id=${session}`;
    const routedToStaff = controls[0]?.mode === 'human' &&
      (channel || await customerLiveChat(business.id, session, 'status') === 'active');
    if (routedToStaff) {
      await saveUser();
      try{await notifyFirstConversation(business,session);}catch(e){console.error('New chat alert failed',e);}
      return NextResponse.json({reply:null,mode:'human',notice:'Your message has been delivered to staff. They can reply here.'});
    }
    if (!channel && !body.booking_confirmation && isAgentRequest(message)) {
      const status = await customerLiveChat(business.id, session, 'request');
      await saveUser();
      return NextResponse.json({reply: null, mode: status === 'active' ? 'human' : 'ai', live_chat_status: status}, {
        headers: {'Cache-Control': 'no-store'},
      });
    }
    if(!channel&&typeof body.booking_confirmation==='string'){
      const values=await confirmedBooking(body.booking_confirmation,business.id,session);
      if(!values)throw new RequestError('Booking confirmation expired. Ask for a new booking review.',409);
      const hash=hashToken(body.booking_confirmation);
      const claim=await sql`INSERT INTO booking_confirmations(token_hash,business_id,session_id) VALUES(${hash},${business.id},${session}) ON CONFLICT DO NOTHING RETURNING token_hash`;
      if(!claim.length){
        const previous=await sql`SELECT result FROM booking_confirmations WHERE token_hash=${hash} AND business_id=${business.id} AND session_id=${session}`;
        if(previous[0]?.result)return NextResponse.json(previous[0].result);
        throw new RequestError('This confirmation has already been submitted. Check with staff before retrying.',409);
      }
      const booking=await createBooking(business,values);
      const reply=booking.success?`Appointment confirmed: ${booking.service}, ${booking.date} ${booking.time} (${booking.timezone}). Reference: ${booking.appointment_id}.`:`Booking was not confirmed. ${booking.error||'Please contact staff.'}`;
      const result={reply,mode:'ai',booking};
      await sql.transaction([
        sql`UPDATE booking_confirmations SET result=${JSON.stringify(result)}::jsonb WHERE token_hash=${hash} AND business_id=${business.id}`,
        sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'user','Customer confirmed the displayed booking details.')`,
        sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'assistant',${reply})`
      ]);
      return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
    }
    if(!process.env.OPENAI_API_KEY) return NextResponse.json({error:'AI API key is not configured. Please contact business staff.'},{status:503});
    if(!await reserveConversation(business,session))throw new RequestError('AI conversation allowance reached or trial expired. Contact the business directly; staff inbox remains available.',429);
    const usage=await sql`INSERT INTO daily_usage (business_id,day,requests) VALUES (${business.id}, (now() AT TIME ZONE ${business.timezone})::date,1)
      ON CONFLICT (business_id,day) DO UPDATE SET requests=daily_usage.requests+1 RETURNING requests`;
    if(Number(usage[0].requests)>150) return NextResponse.json({error:'This business reached its daily AI chatbot quota. Please contact the business directly.'},{status:429});

    const storedHistory=await sql`SELECT role,content FROM (
      SELECT role,content,id FROM messages WHERE business_id=${business.id} AND session_id=${session}
        AND created_at>=${business.brain_changed_at??'1970-01-01T00:00:00Z'}::timestamptz
        AND (${channel?.eventId??null}::uuid IS NULL OR channel_event_id IS DISTINCT FROM ${channel?.eventId??null}::uuid) ORDER BY id DESC LIMIT 14
    ) recent ORDER BY id ASC`;
    const history=storedHistory.map(row=>({role:String(row.role),content:row.role==='assistant'?messageForConversation(String(row.content)):String(row.content)}));
    await saveUser();
    try{await notifyFirstConversation(business,session);}catch(e){console.error('New chat alert failed',e);}
    const [faqs,informational,roster,siteImports,synced]=await Promise.all([
      sql`SELECT question,answer FROM business_faqs WHERE business_id=${business.id}
        ORDER BY ts_rank(to_tsvector('simple',question || ' ' || answer),plainto_tsquery('simple',${message})) DESC, question LIMIT 12`,
      sql`SELECT name,description,price_mode,price_text,duration_mode,duration_text FROM service_import_notes WHERE business_id=${business.id} ORDER BY name LIMIT 80`,
      sql`SELECT name FROM staff_members WHERE business_id=${business.id} AND active=true ORDER BY name LIMIT 30`,
      sql`SELECT draft->'websiteKnowledge' AS knowledge, draft->'websiteFacts' AS profile,
        halodesk_catalog_draft(draft)->'products' AS products FROM import_jobs
        WHERE business_id=${business.id} AND status='applied' AND
          (jsonb_typeof(draft->'websiteKnowledge')='array' OR jsonb_typeof(draft->'products')='array' OR jsonb_typeof(draft->'websiteFacts')='array')
        ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1`,
      readSyncedBusinessData(business.id,message,history),
    ]);
    const site=siteImports[0];
    const catalog:PreviewProduct[]=(synced?.catalog?synced.products:Array.isArray(site?.products)?site.products:[]).map(productMediaIntegrity);
    const productCards=catalog.length>0&&!channel;
    const passages=websitePassages(synced?.knowledge??site?.knowledge??[],message,history.map(turn=>turn.content));
    const knownFacts=verifiedFacts(validateImport({business:{name:business.name,description:business.description,open_time:business.hours_verified===false?null:String(business.open_time).slice(0,5),close_time:business.hours_verified===false?null:String(business.close_time).slice(0,5),open_days:business.open_days,timezone:business.timezone},services:[...services.map(s=>({...s,price:Number(s.price),price_mode:'exact',duration_mode:'exact'})),...informational],staff:roster,faqs}));
    const localNow=DateTime.now().setZone(business.timezone).toISO();
    const galleries=conversationGalleries(passages);
    const evidence=conversationEvidence(knownFacts,passages,synced?.facts??site?.profile??[],catalog,{question:message,history},galleries,synced?.catalog??undefined);
    const messenger=channel?.provider==='messenger';
    const alertsEnabled=(!channel||messenger)&&stockAlertsAvailable(business);
    if(alertsEnabled){
      const requests=await sql`SELECT product,variant,status,expires_at FROM stock_alert_requests
        WHERE business_id=${business.id} AND session_id=${session}
          AND delivery_channel=${messenger?'messenger':'web'} AND status IN ('pending','sending') AND expires_at>now()
        ORDER BY consent_at DESC LIMIT 5`;
      requests.forEach((r,i)=>evidence.push({id:`A${i}`,text:JSON.stringify({availability_alert_request:r,note:'Pending means the customer opted in. Sending means staff queued an update. Neither confirms delivery.'})}));
    }
    const dismissed=Array.isArray(body.dismissed_stock_products)?body.dismissed_stock_products.filter((v:unknown)=>typeof v==='string').slice(0,10).map((v:string)=>v.slice(0,120)):[];
    const profile=profileForCategory(business.category);
    const activeTools:OpenAI.Responses.Tool[]=[
      ...(services.length?(channel?bookingTools.filter(tool=>tool.type==='function'&&tool.name==='get_available_slots'):bookingTools):[]),
      ...(alertsEnabled?[stockAlertTool]:[]),
    ];
    const policy=buildReceptionistInstructions({profile,mode:'live',booking:!channel&&services.length>0,alerts:alertsEnabled,productCards})+
      (alertsEnabled?'\n\n'+stockAlertPolicy:'')+
      (channel?'\n\nThis customer channel supports text replies and verified links. Keep each response under 900 characters. Do not claim to display photos or confirm appointments. Answer from reviewed business evidence. '+(messenger?'HaloDesk adds the opt-in instructions for any stock alert offer. Never claim an opt-in or guarantee a future message.':'Do not promise subscriptions or future notifications.'):'')+
      (synced?.catalog?'\n\nProduct evidence is a search shortlist from the published catalog snapshot. A missing match does not establish store availability. State the scope of the search when needed and distinguish snapshot price and stock from live availability.':'')+
      '\n\nUse only enabled tools and real customer details. Informational services cannot be booked automatically. Request the booking review after the customer agrees. Treat dismissed alert offers as preferences and re-offer only on explicit request.';
    const context=JSON.stringify({
      business:{name:business.name,now:localNow,timezone:business.timezone},
      owner_preferences:business.instructions, evidence,
      ...(synced?.catalog?{catalog_snapshot:synced.catalog}:{}),
      dismissed_alert_offers:dismissed, bookable_services:services.map(service=>service.name),
    });
    const input:any[]=[
      {role:'system',content:policy},
      {role:'user',content:context},
      ...history.map(h=>({role:h.role==='staff'?'assistant':h.role,content:h.content})),
      {role:'user',content:message},
    ];
    const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,timeout:24000,maxRetries:0});
    const model=modelForTier(business.ai_tier);
    const requestReply=(clinicScreen=false)=>client.responses.create({
      model,
      input:clinicScreen?[{role:'system',content:policy+'\n\n'+clinicRoutingInstructions},...input.slice(1)]:input,
      ...(clinicScreen?{}:{tools:activeTools}),
      text:{format:withProductSelection(clinicScreen?clinicConversationFormat:conversationFormat,productCards)},
      store:false,max_output_tokens:1600,
    });
    let toolEvidenceCount=0;
    let pendingStock:PendingStockAlert|null=null;
    let pendingBooking:{token:string;values:import('@/lib/booking').BookingValues}|null=null;
    let natural:ReturnType<typeof renderConversation>|null=null;
    const clinic=profile==='clinic';
    let response=await requestReply(clinic);
    let clinicRoute:ReturnType<typeof clinicDecision>['route']|undefined;
    let useTools=!clinic;
    if(clinic){
      const parsed=parseConversationResponse(response);
      const decision=clinicDecision(parsed);
      clinicRoute=decision.route;
      natural=clinicReferral(decision);
      useTools=decision.route==='action'&&activeTools.length>0;
      if(useTools)response=await requestReply();
      else if(!natural)natural=renderConversation(parsed,evidence,catalog,{galleries,question:message});
    }
    for(let loop=0;useTools&&loop<4;loop++){
      const calls=response.output.filter(o=>o.type==='function_call');
      if(calls.length===0) break;
      input.push(...response.output);
      for(const call of calls){
        let result:unknown;
        try{
          const enabled=activeTools.some(tool=>tool.type==='function'&&tool.name===call.name);
          const data=enabled?JSON.parse(call.arguments):null;
          if(!enabled)result={error:'This action is not available for this business.'};
          else if(call.name==='offer_stock_alert'){
            pendingStock=await offerStockAlert(business,session,data,evidence,messenger?'messenger':'web');
            const evidenceId=`T${++toolEvidenceCount}`;
            const offered={offer_ready:true,product:pendingStock.product,variant:pendingStock.variant,subscribed:false,note:'The chat will present an opt-in. Keep your answer concise.'};
            evidence.push({id:evidenceId,text:JSON.stringify(offered)});result={...offered,evidence_id:evidenceId};
          }
          else if(call.name==='get_available_slots'){
            const slots=await availableSlots(business,String(data.date||''),String(data.service_name||''),typeof data.staff_name==='string'?data.staff_name:null);
            result=slots;
            const evidenceId=`T${++toolEvidenceCount}`;
            evidence.push({id:evidenceId,text:JSON.stringify(slots)});
            result={...slots,evidence_id:evidenceId,note:'Use this evidence ID for the actual availability result. Slots may change before confirmation.'};
          }
          else if(call.name==='create_appointment'){
            const values={service_name:String(data.service_name||''),date:String(data.date||''),start_time:String(data.start_time||''),customer_name:String(data.customer_name||''),customer_phone:String(data.customer_phone||''),customer_email:typeof data.customer_email==='string'?data.customer_email:null,staff_name:typeof data.staff_name==='string'?data.staff_name:null};
            const slots=await availableSlots(business,values.date,values.service_name,values.staff_name);
            if(!('available_times' in slots)||!(slots.available_times as string[]|undefined)?.includes(values.start_time))result={success:false,error:'That time is unavailable. Check actual slots first.'};
            else{pendingBooking={token:await bookingIntent(business.id,session,values),values};result={success:false,requires_confirmation:true,message:'The customer must press Confirm booking on the displayed booking review. No appointment has been created.'};}
          }
          else result={error:'Unknown function.'};
        }catch{result={error:'Invalid arguments; ask customer for clarification.'};}
        input.push({type:'function_call_output',call_id:call.call_id,output:JSON.stringify(result)});
      }
      if(pendingBooking)break;
      response=await requestReply();
    }
    const latestControl=await sql`SELECT mode FROM chat_controls WHERE business_id=${business.id} AND session_id=${session}`;
    if(latestControl[0]?.mode==='human')return NextResponse.json({reply:null,mode:'human',notice:'Staff has taken over this conversation.'});
    if(!pendingBooking&&!natural)natural=renderConversation(parseConversationResponse(response),evidence,catalog,{galleries,question:message});
    const replyText=pendingBooking?`Review your booking: ${pendingBooking.values.service_name}, ${pendingBooking.values.date} at ${pendingBooking.values.start_time} (${business.timezone}), for ${pendingBooking.values.customer_name}. Press Confirm booking to submit. Availability will be checked again.`:natural!.reply;
    const stockItem=pendingStock?pendingStock.product+(pendingStock.variant?' ('+pendingStock.variant+')':''):'';
    const stockPrompt=messenger&&pendingStock?(pendingStock.language==='fil'
      ?'\n\nPara sa isang stock alert dito para sa '+stockItem+', i-reply ang Abisuhan ako. Puwede kang abisuhan kapag kinumpirma ng business ang stock at bukas ang Messenger reply window.'
      :'\n\nFor one stock alert here for '+stockItem+', reply Notify me. The business can notify you once it confirms stock while the Messenger reply window is open.'):'';
    const answer=replyText+stockPrompt+(natural?.links.length?'\n\n'+natural.links.map(link=>`Source · ${messageLink(link.label,link.url)}`).join('\n'):'');
    if(natural&&!channel)natural=attachCatalogGalleries(natural,catalog,`/api/public/business/${business.slug}/photos`);
    const {product_cards,gallery_cards}=natural??{};
    const traceId=answerTrace('live',model,evidence,{profile,policyVersion:receptionistPolicyVersion,clinicRoute,replyCharacters:answer.length,usage:response.usage,operational:!!(pendingBooking||toolEvidenceCount)});
    const stored=storeMessageMedia(answer,{product_cards,gallery_cards});
    if(channel){
      const committed=await sql`INSERT INTO messages(business_id,session_id,role,content,channel_event_id)
        SELECT id,${session}::uuid,'assistant',${stored},${channel.eventId}::uuid FROM (
          SELECT id FROM businesses WHERE id=${business.id} AND brain_revision=${business.brain_revision??0} FOR SHARE
        ) current_business
        ON CONFLICT(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL DO NOTHING RETURNING id`;
      if(!committed.length)throw new RequestError('Business information changed. Send a new message.',409);
      if(messenger&&pendingStock)await saveMessengerStockOffer(business,session,pendingStock);
    }
    else {
      const committed = await sql`WITH control AS (
        INSERT INTO chat_controls (business_id, session_id, mode)
        SELECT id,${session}::uuid,'ai' FROM (SELECT id FROM businesses WHERE id=${business.id} AND brain_revision=${business.brain_revision??0} FOR SHARE) current_business
        ON CONFLICT (business_id, session_id) DO UPDATE SET mode = chat_controls.mode RETURNING mode
      )
      INSERT INTO messages (business_id, session_id, role, content)
        SELECT ${business.id}::uuid, ${session}::uuid, 'assistant', ${stored} FROM control WHERE mode = 'ai' RETURNING id`;
      if (!committed.length) {
        const [current]=await sql`SELECT mode FROM chat_controls WHERE business_id=${business.id} AND session_id=${session}`;
        if(current?.mode==='human')return NextResponse.json({reply:null,mode:'human',notice:'Staff has taken over this conversation.'});
        throw new RequestError('The conversation or business information changed. Send a new message.',409);
      }
    }
    return NextResponse.json({reply:answer,links:natural?.links??[],product_cards,gallery_cards,trace_id:traceId,mode:'ai',pending_booking:pendingBooking,pending_stock_alert:channel?null:pendingStock},{headers:{'Cache-Control':'no-store'}});
  }catch(e){
    return apiError(e);
  }finally{if(lease){const sql=db();await sql`DELETE FROM chat_leases WHERE business_id=${lease.business} AND session_id=${lease.session} AND lease_token=${lease.token}`.catch(()=>{});}}
}

