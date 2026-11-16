import {DateTime} from 'luxon';
import {db,type Business} from './db';
import {bookingContact,createBooking,type BookingValues} from './booking';

type Language='en'|'fil';
export type MessengerBookingReview={id:string;values:BookingValues;language:Language};
const actionPattern=/^(confirm|cancel) booking ([a-f0-9]{8})[.!]?$/i;
const quickReplyPattern=/^halodesk:booking:(confirm|cancel):([a-f0-9]{8})$/;

export function messengerBookingLanguage(text:string):Language {
  return /\b(?:po|opo|boss|kamusta|kumusta|ako|gusto|bukas|kayo|(?:pwede|puwede)(?:ng)?|paki|magkano|saan|patingin|larawan|litrato|nyo|niyo|kumausap|anong|serbisyo)\b/i.test(text)?'fil':'en';
}

/** Only recognized payloads from the signed webhook become booking commands. */
export function messengerBookingReplyText(payload:unknown):string|undefined {
  const match=typeof payload==='string'?quickReplyPattern.exec(payload):null;
  return match?match[1]+' booking '+match[2]:undefined;
}

export function messengerBookingButtons(reviewId:string,language:Language) {
  const code=reviewId.slice(0,8);
  return [
    {content_type:'text',title:language==='fil'?'I-confirm':'Confirm booking',payload:'halodesk:booking:confirm:'+code},
    {content_type:'text',title:language==='fil'?'Kanselahin':'Cancel review',payload:'halodesk:booking:cancel:'+code},
  ];
}

export function messengerReviewDetails(values:BookingValues,customerTurns:string[]) {
  const turns=customerTurns.join('\n');
  const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const suppliedPhones=(turns.match(/\+?\d[\d ().-]{5,31}\d/g)??[]).map(phone=>phone.replace(/\D/g,''));
  const contact=bookingContact({...values,customer_email:values.customer_email&&turns.toLowerCase().includes(values.customer_email.toLowerCase())?values.customer_email:null});
  if('error' in contact)return {error:contact.error};
  if(!normalized(turns).includes(normalized(contact.name))||!suppliedPhones.includes(contact.phone.replace(/\D/g,'')))
    return {error:'Ask for the customer’s name and phone number in this chat. Use only the details they provide.'};
  return {values:{...values,customer_name:contact.name,customer_phone:contact.phone,customer_email:contact.email}};
}

function bookingTime(date:string,time:string,zone:string) {
  return DateTime.fromISO(date+'T'+time,{zone}).toFormat('ccc, MMM d · h:mm a')+' ('+zone+')';
}

export function messengerBookingReviewText(review:MessengerBookingReview,business:Business,quote=false) {
  const {values,language,id}=review,code=id.slice(0,8).toUpperCase();
  const summary=values.service_name+'\n'+bookingTime(values.date,values.start_time,business.timezone)+'\n'+values.customer_name+
    ' · phone ending '+values.customer_phone.replace(/\D/g,'').slice(-4)+(values.staff_name?'\n'+values.staff_name:'');
  return language==='fil'
    ?'Paki-review ang appointment mo.\n\n'+summary+(quote?'\nKukumpirmahin ng business ang final na presyo.':'')+'\n\nI-confirm ang booking sa button o i-reply ang CONFIRM BOOKING '+code+' sa loob ng 10 minuto. Iche-check ulit ang availability.'
    :'Please review your appointment.\n\n'+summary+(quote?'\nThe business will confirm the final price.':'')+'\n\nTap Confirm booking or reply CONFIRM BOOKING '+code+' within 10 minutes. We’ll check the time again.';
}

export async function handleMessengerBookingCommand(business:Business,session:string,content:string,trackNotification?:(task:Promise<void>)=>void) {
  const action=actionPattern.exec(content.trim());
  if(!action)return null;
  const sql=db(),code=action[2].toLowerCase();
  const [review]=await sql`SELECT r.id,r.details,r.language,r.status FROM messenger_booking_reviews r
    JOIN channel_conversations v ON v.business_id=r.business_id AND v.session_id=r.session_id
    JOIN business_channels c ON c.id=v.channel_id AND c.business_id=v.business_id
    WHERE r.business_id=${business.id} AND r.session_id=${session} AND left(r.id::text,8)=${code}
      AND r.expires_at>now() AND r.brain_revision=${business.brain_revision??0} AND c.provider='messenger'
      AND EXISTS(SELECT 1 FROM messages m JOIN channel_outgoing o ON o.message_id=m.id
        WHERE m.business_id=r.business_id AND m.session_id=r.session_id AND m.channel_event_id=r.offer_event_id
          AND m.role='assistant' AND o.status IN ('sending','sent','delivery_unknown'))`;
  if(!review)return 'That booking review is unavailable. Tell me the service and date you’d like so we can check again.';
  const fil=review.language==='fil';
  if(review.status==='confirmed'){
    return fil?'Confirmed na ang appointment. Reference '+review.id+'.':'This appointment is already confirmed. Reference '+review.id+'.';
  }
  if(review.status==='cancelled')return fil?'Kinansela na ang review. Anong oras ang gusto mong i-check?':'That review was cancelled. What time would you like me to check?';
  if(action[1].toLowerCase()==='cancel'){
    const rows=await sql`UPDATE messenger_booking_reviews SET status='cancelled',details=NULL
      WHERE id=${review.id} AND business_id=${business.id} AND session_id=${session} AND status='pending' RETURNING id`;
    if(!rows.length)return 'The review status changed. Please check the latest message.';
    return fil?'Kinansela ang booking review.':'The booking review was cancelled.';
  }
  const result=await createBooking(business,review.details as BookingValues,{id:review.id,session,trackNotification});
  if(result.success&&result.date&&result.time&&result.timezone){
    const details=result.service+'\n'+bookingTime(result.date,result.time,result.timezone)+'\nReference '+result.appointment_id;
    return (fil?'Confirmed na ang appointment mo.\n\n':'Your appointment is confirmed.\n\n')+details;
  }
  // The database may commit before an acknowledgement reaches the worker.
  const [current]=await sql`SELECT status FROM messenger_booking_reviews
    WHERE id=${review.id} AND business_id=${business.id} AND session_id=${session}`;
  if(current?.status==='confirmed')return fil?'Confirmed na ang appointment. Reference '+review.id+'.':'This appointment is already confirmed. Reference '+review.id+'.';
  return fil
    ?'Hindi nakumpirma ang appointment. Puwede akong mag-check ng ibang oras para sa iyo.'
    :'The appointment could not be confirmed. I can check another time for you.';
}
