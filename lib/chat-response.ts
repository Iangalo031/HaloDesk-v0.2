import {customerLiveChat} from './live-chat';
import {channelHandoffReply,isAgentRequest} from './live-chat-model';
import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import {randomUUID} from 'node:crypto';
import {reserveConversation} from '@/lib/usage';
import {reserveBusinessAIRequest} from '@/lib/ai-usage';
import {bookingIntent,confirmedBooking} from '@/lib/booking-confirmation';
import {boundedJson,sourceKey,hashToken,isSameOrigin,RequestError} from '@/lib/request-security';
import {validateImport} from '@/lib/import-draft';
import {verifiedFacts} from '@/lib/verified-facts';
import {apiError} from '@/lib/api-errors';
import {messageLink,messageForConversation} from '@/lib/chat-message';
import {storeMessageMedia,splitMessageMedia} from '@/lib/product-media';
import type {PreviewProduct} from '@/lib/preview-catalog';
import {readPublishedGalleryPages,readSyncedBusinessData} from '@/lib/business-sync';
import {attachCatalogGalleries} from '@/lib/catalog-gallery-server';
import {productMediaIntegrity} from '@/lib/product-media-integrity';

import {websitePassages} from '@/lib/website-knowledge';
import {conversationEvidence,conversationGalleries,conversationFormat,parseConversationResponse,renderConversation,answerTrace,withProductSelection} from '@/lib/conversation-answer';
import {buildReceptionistInstructions,clinicConversationFormat,clinicDecision,clinicReferral,clinicRoutingInstructions,receptionistPolicyVersion} from '@/lib/receptionist-policy';
import {profileForCategory} from '@/lib/receptionist-style';
import { DateTime } from 'luxon';
import { db, findBusiness, getServices } from '@/lib/db';
import { availableSlots, createBooking, readBookingCalendar } from '@/lib/booking';
import { modelForTier } from '@/lib/ai-model';
import {stockAlertsAvailable,stockAlertTool,stockAlertPolicy,offerStockAlert,saveMessengerStockOffer,type PendingStockAlert} from '@/lib/stock-alerts';
import { notifyFirstConversation } from '@/lib/owner-notifications';
import {handleMessengerBookingCommand,messengerBookingLanguage,messengerBookingReviewText,messengerReviewDetails,type MessengerBookingReview} from '@/lib/messenger-booking';
import {messengerGreeting,messengerSampleRequest,messengerSamples} from '@/lib/messenger-replies';
import {messengerBookingRequest,messengerBookingTurn,type BookingProgress} from '@/lib/messenger-booking-flow';

const maxMessage = 1600;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const bookingTools: OpenAI.Responses.Tool[] = [
  {type:'function',name:'get_available_slots',description:'Get ACTUAL bookable times for an existing service on a date in business local time. Use before offering or promising a time.',strict:true,parameters:{type:'object',properties:{service_name:{type:'string'},date:{type:'string',description:'YYYY-MM-DD in business local timezone'},staff_name:{type:['string','null'],description:'Optional named staff member; null means any eligible staff.'}},required:['service_name','date','staff_name'],additionalProperties:false}},
  {type:'function',name:'create_appointment',description:'Prepare an appointment review after the customer agrees to the service, date and time and provides their name and phone. The review requires the customer to press Confirm booking before the server can create an appointment.',strict:true,parameters:{type:'object',properties:{service_name:{type:'string'},date:{type:'string',description:'YYYY-MM-DD'},start_time:{type:'string',description:'24-hour HH:mm in business local time'},customer_name:{type:'string'},customer_phone:{type:'string'},customer_email:{type:['string','null']},staff_name:{type:['string','null']}},required:['service_name','date','start_time','customer_name','customer_phone','customer_email','staff_name'],additionalProperties:false}}
];

export type ChannelChatContext={eventId:string;source:string;provider?:'messenger'|'instagram'|'whatsapp';trackNotification?:(task:Promise<void>)=>void};

async function saveChannelAnswer(business:NonNullable<Awaited<ReturnType<typeof findBusiness>>>,session:string,eventId:string,content:string,review?:MessengerBookingReview,progress?:BookingProgress|null){
  const rows=await db()`WITH current_business AS (
    SELECT b.id FROM businesses b JOIN channel_incoming i ON i.business_id=b.id
    JOIN business_channels c ON c.id=i.channel_id AND c.business_id=b.id
    WHERE b.id=${business.id} AND b.active AND b.brain_revision=${business.brain_revision??0}
      AND i.id=${eventId} AND i.session_id=${session} AND i.status='processing'
      AND c.auto_reply AND c.subscribed AND c.expires_at>now()
      AND NOT EXISTS(SELECT 1 FROM chat_controls WHERE business_id=b.id AND session_id=i.session_id AND mode='human')
    FOR SHARE OF b
  ), saved AS (
    INSERT INTO messages(business_id,session_id,role,content,channel_event_id)
    SELECT id,${session}::uuid,'assistant',${content},${eventId}::uuid FROM current_business
    ON CONFLICT(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL DO NOTHING
    RETURNING id,business_id,session_id
  ), review AS (
    INSERT INTO messenger_booking_reviews(business_id,session_id,id,offer_event_id,brain_revision,language,details)
    SELECT business_id,session_id,${review?.id??null}::uuid,${eventId}::uuid,${business.brain_revision??0}::int,
      ${review?.language??null},${review?JSON.stringify(review.values):null}::jsonb
    FROM saved WHERE ${Boolean(review)}
    ON CONFLICT(business_id,session_id) DO UPDATE SET id=excluded.id,offer_event_id=excluded.offer_event_id,
      brain_revision=excluded.brain_revision,language=excluded.language,details=excluded.details,status='pending',expires_at=excluded.expires_at
  ), progress AS (
    INSERT INTO messenger_booking_progress(business_id,session_id,brain_revision,details)
    SELECT business_id,session_id,${business.brain_revision??0}::int,${progress?JSON.stringify(progress):null}::jsonb
    FROM saved WHERE ${!!progress}
    ON CONFLICT(business_id,session_id) DO UPDATE SET brain_revision=excluded.brain_revision,
      details=excluded.details,expires_at=excluded.expires_at
  ), cleared AS (
    DELETE FROM messenger_booking_progress p USING saved
    WHERE p.business_id=saved.business_id AND p.session_id=saved.session_id AND ${progress===null||!!review}
  ) SELECT id FROM saved`;
  if(!rows.length)throw new RequestError('Conversation access or business information changed. Send a new message.',409);
}

/** Only the signed-webhook worker supplies transport context; public HTTP input cannot select it. */
export async function chatResponse(req: Request,channel?:ChannelChatContext){
  let lease:{business:string;session:string;token:string}|null=null;
  let budgetBusiness:Awaited<ReturnType<typeof findBusiness>>=null,budgetMessage='';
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
    budgetBusiness=business;budgetMessage=message;
    const sql=db();
    if(!channel&&(await sql`SELECT 1 FROM channel_conversations WHERE business_id=${business.id} AND session_id=${session} UNION ALL SELECT 1 FROM messages WHERE business_id=${business.id} AND session_id=${session} AND channel_event_id IS NOT NULL LIMIT 1`).length)
      throw new RequestError('Use the connected customer channel for this conversation.',403);
    if(channel){
      const event=await sql`SELECT 1 FROM channel_incoming i JOIN business_channels c ON c.id=i.channel_id WHERE i.id=${channel.eventId} AND i.business_id=${business.id} AND i.session_id=${session} AND c.provider=${channel.provider} AND i.status='processing' AND c.auto_reply=true AND c.subscribed=true AND c.expires_at>now()`;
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
    async function requireConversationAllowance(){
      if(!await reserveConversation(business!,session))throw new RequestError('AI conversation allowance reached or trial expired. Staff inbox remains available.',429);
    }
    async function notifyConversation(){
      const task=notifyFirstConversation(business!,session).catch(error=>{console.error('New chat alert failed',error);});
      if(channel?.trackNotification)channel.trackNotification(task);
      else await task;
    }
    const messenger=channel?.provider==='messenger',profile=profileForCategory(business.category);
    const [control]=await sql`SELECT (SELECT mode FROM chat_controls WHERE business_id=${business.id} AND session_id=${session}) AS mode,
      EXISTS(SELECT 1 FROM live_chat_requests WHERE business_id=${business.id} AND session_id=${session} AND status='active') AS managed`;
    const routedToStaff = control.mode === 'human' &&
      (channel && !control.managed || await customerLiveChat(business.id, session, 'status') === 'active');
    if (routedToStaff) {
      await saveUser();
      await notifyConversation();
      return NextResponse.json({reply:null,mode:'human',notice:'Your message has been delivered to staff. They can reply here.'});
    }
    if (!body.booking_confirmation && isAgentRequest(message)) {
      await saveUser();
      const status = await customerLiveChat(business.id, session, 'request');
      if (channel && status !== 'active') {
        const reply=channelHandoffReply(status,messengerBookingLanguage(message)==='fil');
        await saveChannelAnswer(business,session,channel.eventId,reply);
        return NextResponse.json({reply,mode:'ai',live_chat_status:status},{headers:{'Cache-Control':'no-store'}});
      }
      return NextResponse.json({reply:null,mode:status==='active'?'human':'ai',live_chat_status:status},{headers:{'Cache-Control':'no-store'}});
    }
    let bookingServices:Awaited<ReturnType<typeof getServices>>|undefined;
    if(messenger){
      const direct=messengerGreeting(message)??await handleMessengerBookingCommand(business,session,message,channel.trackNotification);
      if(direct){
        await saveUser();
        await saveChannelAnswer(business,session,channel.eventId,direct);
        await notifyConversation();
        return NextResponse.json({reply:direct,mode:'ai'},{headers:{'Cache-Control':'no-store'}});
      }
      if(profile!=='clinic'){
        if(profile!=='retail'&&messengerSampleRequest(message)){
          const pages=await readPublishedGalleryPages(business.id);
          const samples=messengerSamples(message,conversationGalleries(pages),pages);
          if(samples){
            await requireConversationAllowance();
            await saveUser();
            const media={gallery_cards:samples.galleries};
            await saveChannelAnswer(business,session,channel.eventId,storeMessageMedia(samples.text,media));
            await notifyConversation();
            return NextResponse.json({reply:samples.text,...media,mode:'ai'},{headers:{'Cache-Control':'no-store'}});
          }
        }
        const [progress]=await sql`SELECT details FROM messenger_booking_progress WHERE business_id=${business.id} AND session_id=${session}
          AND brain_revision=${business.brain_revision??0} AND expires_at>now()`;
        if(progress || messengerBookingRequest(message)){
          bookingServices=await getServices(business.id);
          const turn=await messengerBookingTurn(business,message,bookingServices,progress?.details??null);
          if(turn){
            await requireConversationAllowance();
            await saveUser();
            await saveChannelAnswer(business,session,channel.eventId,turn.text,turn.review,turn.progress);
            await notifyConversation();
            return NextResponse.json({reply:turn.text,mode:'ai'},{headers:{'Cache-Control':'no-store'}});
          }
        }
      }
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
    await requireConversationAllowance();

    const storedHistory=await sql`SELECT role,content FROM (
      SELECT role,content,id FROM messages WHERE business_id=${business.id} AND session_id=${session}
        AND created_at>=${business.brain_changed_at??'1970-01-01T00:00:00Z'}::timestamptz
        AND (${channel?.eventId??null}::uuid IS NULL OR channel_event_id IS DISTINCT FROM ${channel?.eventId??null}::uuid) ORDER BY id DESC LIMIT 14
    ) recent ORDER BY id ASC`;
    const history=storedHistory.map(row=>({role:String(row.role),content:row.role==='assistant'?messageForConversation(String(row.content)):String(row.content)}));
    await saveUser();
    await notifyConversation();
    const [services,faqs,informational,roster,siteImports,synced,calendar]=await Promise.all([
      bookingServices??getServices(business.id),
      sql`SELECT question,answer FROM business_faqs WHERE business_id=${business.id}
        ORDER BY ts_rank(to_tsvector('simple',question || ' ' || answer),plainto_tsquery('simple',${message})) DESC, question LIMIT 12`,
      sql`SELECT name,description,price_mode,price_text,duration_mode,duration_text FROM service_import_notes WHERE business_id=${business.id} ORDER BY name LIMIT 80`,
      messenger?[]:sql`SELECT name FROM staff_members WHERE business_id=${business.id} AND active=true ORDER BY name LIMIT 30`,
      sql`SELECT draft->'websiteKnowledge' AS knowledge, draft->'websiteFacts' AS profile,
        halodesk_catalog_draft(draft)->'products' AS products FROM import_jobs
        WHERE business_id=${business.id} AND status='applied' AND
          (jsonb_typeof(draft->'websiteKnowledge')='array' OR jsonb_typeof(draft->'products')='array' OR jsonb_typeof(draft->'websiteFacts')='array')
        ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1`,
      readSyncedBusinessData(business.id,message,history),
      messenger?readBookingCalendar(business.id):null,
    ]);
    const site=siteImports[0];
    const catalog:PreviewProduct[]=(synced?.catalog?synced.products:Array.isArray(site?.products)?site.products:[]).map(productMediaIntegrity);
    const knowledge=synced?.knowledge??site?.knowledge??[];
    const productCards=catalog.length>0&&(!channel||messenger);
    const passages=websitePassages(knowledge,message,history.map(turn=>turn.content),messenger?9_000:undefined);
    const staff=messenger?(calendar?.staff_names??[]).map(name=>({name})):roster;
    const serviceFacts=services.map(service=>({
      ...service,
      price:service.price===null?null:Number(service.price),
      price_mode:service.price===null?'upon_assessment':'exact',
      price_text:service.price===null?[service.price_note,'Final price is confirmed by the business.'].filter(Boolean).join(' '):'',
      duration_mode:service.duration_note?'estimated':'exact',duration_text:service.duration_note,
    }));
    const knownFacts=verifiedFacts(validateImport({business:{name:business.name,description:business.description,open_time:business.hours_verified===false?null:String(business.open_time).slice(0,5),close_time:business.hours_verified===false?null:String(business.close_time).slice(0,5),open_days:business.open_days,timezone:business.timezone},services:[...serviceFacts,...informational],staff,faqs}));
    const localNow=DateTime.now().setZone(business.timezone).toISO();
    const galleries=conversationGalleries(messenger?knowledge:passages);
    const serviceNames=services.map(service=>service.name);
    const bookingEnabled=services.length>0&&(!channel||(messenger&&!!calendar?.hours&&calendar.service&&calendar.staff));
    const evidence=conversationEvidence(knownFacts,passages,synced?.facts??site?.profile??[],catalog,{question:message,history},galleries,synced?.catalog??undefined);
    const alertsEnabled=(!channel||messenger)&&stockAlertsAvailable(business);
    if(alertsEnabled){
      const requests=await sql`SELECT product,variant,status,expires_at FROM stock_alert_requests
        WHERE business_id=${business.id} AND session_id=${session}
          AND delivery_channel=${messenger?'messenger':'web'} AND status IN ('pending','sending') AND expires_at>now()
        ORDER BY consent_at DESC LIMIT 5`;
      requests.forEach((r,i)=>evidence.push({id:`A${i}`,text:JSON.stringify({availability_alert_request:r,note:'Pending means the customer opted in. Sending means staff queued an update. Neither confirms delivery.'})}));
    }
    const dismissed=Array.isArray(body.dismissed_stock_products)?body.dismissed_stock_products.filter((v:unknown)=>typeof v==='string').slice(0,10).map((v:string)=>v.slice(0,120)):[];
    const activeTools:OpenAI.Responses.Tool[]=[
      ...(bookingEnabled?bookingTools:channel&&!messenger&&services.length?bookingTools.slice(0,1):[]),
      ...(alertsEnabled?[stockAlertTool]:[]),
    ];
    const policy=buildReceptionistInstructions({profile,mode:'live',booking:bookingEnabled,alerts:alertsEnabled,productCards})+
      (alertsEnabled?'\n\n'+stockAlertPolicy:'')+
      (messenger?'\n\nMessenger supports text replies and reviewed image attachments. Answer from reviewed business evidence. Cite a matching gallery for work samples and select the matching product card for product photos. For current appointment availability, use the calendar tool. A published list of services alone gives no appointment availability. Match the customer’s language.':
        channel?'\n\nThis customer channel supports text replies and verified links. Keep each response under 900 characters. Do not claim to display photos or confirm appointments. Answer from reviewed business evidence. Do not promise subscriptions or future notifications.':'')+
      (synced?.catalog?'\n\nProduct evidence is a search shortlist from the published catalog snapshot. A missing match does not establish store availability. State the scope of the search when needed and distinguish snapshot price and stock from live availability.':'')+
      '\n\nUse only enabled tools and real customer details. Informational services cannot be booked automatically. Request the booking review after the customer agrees. Treat dismissed alert offers as preferences and re-offer only on explicit request.';
    const context=JSON.stringify({
      business:{name:business.name,now:localNow,timezone:business.timezone},
      owner_preferences:business.instructions, evidence,
      ...(synced?.catalog?{catalog_snapshot:synced.catalog}:{}),
      dismissed_alert_offers:dismissed, bookable_services:messenger&&!bookingEnabled?[]:serviceNames,
    });
    const input:any[]=[
      {role:'system',content:policy},
      {role:'user',content:context},
      ...history.map(h=>({role:h.role==='staff'?'assistant':h.role,content:h.content})),
      {role:'user',content:message},
    ];
    const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,timeout:24000,maxRetries:0});
    const model=modelForTier(business.ai_tier);
    const modelBudget=messenger?AbortSignal.timeout(18000):undefined;
    const modelFallback=messengerBookingLanguage(message)==='fil'
      ?'Hindi ko masagot nang maayos ang tanong ngayon. Puwede mo bang sabihin kung anong service o detalye ang kailangan mo?'
      :'I couldn’t complete that answer. Which service or detail can I help you with?';
    let modelMs=0, modelCalls=0;
    const requestReply=async (clinicScreen=false):Promise<Pick<OpenAI.Responses.Response,'status'|'output'|'output_text'|'usage'>>=>{
      await reserveBusinessAIRequest(business.id,true);
      const start=Date.now();
      modelCalls++;
      try{return await client.responses.create({
        model,
        input:clinicScreen?[{role:'system',content:policy+'\n\n'+clinicRoutingInstructions},...input.slice(1)]:input,
        ...(clinicScreen?{}:{tools:activeTools}),
        text:{format:withProductSelection(clinicScreen?clinicConversationFormat:conversationFormat,productCards)},
        store:false,max_output_tokens:messenger?1100:1600,
      },{signal:modelBudget});}catch(error){
        if(!messenger||clinicScreen||profile==='clinic')throw error;
        console.warn('[HaloDesk Messenger model fallback]',{reference:channel.eventId,type:error instanceof Error?error.name:'unknown'});
        return {status:'completed',output:[],output_text:JSON.stringify({parts:[{kind:'conversation',text:modelFallback,evidence_ids:[]}]}),usage:undefined};
      }finally{modelMs+=Date.now()-start;}
    };
    let toolEvidenceCount=0;
    let pendingStock:PendingStockAlert|null=null;
    let pendingBooking:{token:string;values:import('@/lib/booking').BookingValues}|null=null;
    let messengerReview:MessengerBookingReview|undefined;
    let bookingNeedsQuote=false;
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
            const details=messenger?messengerReviewDetails(values,[...history.filter(turn=>turn.role==='user').map(turn=>turn.content),message]):{values};
            if(!details.values)result={success:false,error:details.error};
            else{
              const slots=await availableSlots(business,values.date,values.service_name,values.staff_name);
              if(!('available_times' in slots)||!(slots.available_times as string[]|undefined)?.includes(values.start_time))result={success:false,error:'That time is unavailable. Check actual slots first.'};
              else{
                const serviceName=values.service_name.trim().toLowerCase();
                bookingNeedsQuote=services.find(service=>service.name.toLowerCase()===serviceName)?.price===null;
                if(messenger)messengerReview={id:randomUUID(),values:details.values,
                  language:messengerBookingLanguage([...history.filter(turn=>turn.role==='user').slice(-2).map(turn=>turn.content),message].join(' '))};
                else pendingBooking={token:await bookingIntent(business.id,session,values),values};
                result={success:false,requires_confirmation:true,message:'HaloDesk presents a review for the customer to confirm.'};
              }
            }
          }
          else result={error:'Unknown function.'};
        }catch{result={error:'Invalid arguments; ask customer for clarification.'};}
        input.push({type:'function_call_output',call_id:call.call_id,output:JSON.stringify(result)});
      }
      if(pendingBooking||messengerReview)break;
      response=await requestReply();
    }
    const latestControl=await sql`SELECT mode FROM chat_controls WHERE business_id=${business.id} AND session_id=${session}`;
    if(latestControl[0]?.mode==='human')return NextResponse.json({reply:null,mode:'human',notice:'Staff has taken over this conversation.'});
    if(!pendingBooking&&!messengerReview&&!natural){
      try{natural=renderConversation(parseConversationResponse(response),evidence,catalog,{galleries,question:message});}
      catch(error){
        if(!messenger||clinic||!(error instanceof RequestError))throw error;
        natural={reply:modelFallback,links:[]};
      }
    }
    const replyText=messengerReview?messengerBookingReviewText(messengerReview,business,bookingNeedsQuote):pendingBooking?
      `Review your booking: ${pendingBooking.values.service_name}, ${pendingBooking.values.date} at ${pendingBooking.values.start_time} (${business.timezone}), for ${pendingBooking.values.customer_name}. ${bookingNeedsQuote?'The business will confirm the final price. ':''}Press Confirm booking to submit. Availability will be checked again.`:natural!.reply;
    const stockItem=pendingStock?pendingStock.product+(pendingStock.variant?' ('+pendingStock.variant+')':''):'';
    const stockPrompt=messenger&&pendingStock?(pendingStock.language==='fil'
      ?'\n\nPara sa isang stock alert dito para sa '+stockItem+', i-reply ang Abisuhan ako. Puwede kang abisuhan kapag kinumpirma ng business ang stock at bukas ang Messenger reply window.'
      :'\n\nFor one stock alert here for '+stockItem+', reply Notify me. The business can notify you once it confirms stock while the Messenger reply window is open.'):'';
    const requestedLink=/\b(?:link|url|website|homepage)\b/i.test(message);
    const answer=replyText+stockPrompt+(natural?.links.length&&(!messenger||requestedLink)?'\n\n'+natural.links.map(link=>`Source · ${messageLink(link.label,link.url)}`).join('\n'):'');
    if(natural&&!channel)natural=attachCatalogGalleries(natural,catalog,`/api/public/business/${business.slug}/photos`);
    const {product_cards,gallery_cards}=natural??{};
    const traceId=answerTrace('live',model,evidence,{profile,policyVersion:receptionistPolicyVersion,clinicRoute,replyCharacters:answer.length,usage:response.usage,operational:!!(pendingBooking||messengerReview||toolEvidenceCount)});
    const stored=storeMessageMedia(answer,{product_cards,gallery_cards});
    if(channel){
      await saveChannelAnswer(business,session,channel.eventId,stored,messengerReview);
      if(messenger)console.info('[HaloDesk Messenger timing]',{stage:'model',reference:channel.eventId,modelMs,modelCalls,
        bookingEnabled,calendar:{hours:calendar?.hours===true,service:calendar?.service===true,staff:calendar?.staff===true}});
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
    if(channel&&budgetBusiness&&e instanceof RequestError&&['AI_DAILY_LIMIT','AI_MONTHLY_LIMIT'].includes(e.code??'')){
      const reply=messengerBookingLanguage(budgetMessage)==='fil'
        ?'Pansamantalang naka-pause ang AI replies. Puwede ka pa ring mag-request na makausap ang team dito sa chat.'
        :'AI replies are temporarily paused. You can still ask to speak to our team here in this chat.';
      try{await saveChannelAnswer(budgetBusiness,lease!.session,channel.eventId,reply);return NextResponse.json({reply,mode:'ai'},{headers:{'Cache-Control':'no-store'}});}
      catch(error){return apiError(error);}
    }
    return apiError(e);
  }finally{if(lease){const sql=db();await sql`DELETE FROM chat_leases WHERE business_id=${lease.business} AND session_id=${lease.session} AND lease_token=${lease.token}`.catch(()=>{});}}
}

