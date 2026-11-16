import {randomUUID} from 'node:crypto';
import {DateTime} from 'luxon';
import {availableSlotsForServices, bookingContact, type BookingValues} from './booking';
import type {Business, Service} from './db';
import {messengerBookingLanguage, messengerBookingReviewText, type MessengerBookingReview} from './messenger-booking';
import {catalogKey} from './preview-catalog';

export type BookingProgress = {
  date?: string;
  service?: string;
  time?: string;
  language: 'fil' | 'en';
  next: 'service' | 'date' | 'time' | 'contact';
};
type BookingTurn = {text:string; progress:BookingProgress|null; review?:MessengerBookingReview};

const bookingWords = /\b(?:book(?:ing)?|schedule|appointments?|mag(?:\s*pa)*\s*book|makapag\s*book|reserve)\b/i;
const serviceList = /\b(?:services?|serbisyo)\b/i;
const availabilityWords = /\b(?:available|availability|openings?|slots?)\b/i;
const dayWords = /\b(?:today|tomorrow|tonight|ngayon|bukas|makalawa|mamaya|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/i;
const separateTopic = /\b(?:prices?|magkano|cost|fees?|payment|how much|samples?|photos?|pics?|pictures?|images?|larawan|litrato|portfolio|cancel\w*|resched\w*|policy|policies|refund\w*)\b/i;

export function messengerBookingRequest(text: string) {
  return !separateTopic.test(text) && (bookingWords.test(text) || serviceList.test(text) && availabilityWords.test(text) && dayWords.test(text));
}

function requestedDate(message: string, local: DateTime) {
  const iso = /\b\d{4}-\d{2}-\d{2}\b/.exec(message)?.[0];
  if (iso) return iso;
  const offset = /\b(?:day after tomorrow|makalawa)\b/i.test(message) ? 2
    : /\b(?:tomorrow|bukas)\b/i.test(message) ? 1
    : /\b(?:today|tonight|ngayon|mamaya)\b/i.test(message) ? 0 : null;
  if (offset !== null) return local.plus({days:offset}).toISODate() ?? undefined;
  const weekdays = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
  const weekday = /\b(?:(next)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.exec(message);
  if (!weekday) return undefined;
  const delta = (weekdays.indexOf(weekday[2].toLowerCase()) + 1 - local.weekday + 7) % 7;
  return local.plus({days: delta || (weekday[1] ? 7 : 0)}).toISODate() ?? undefined;
}

function requestedTime(message: string) {
  const clock = /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b/i.exec(message);
  if (clock) {
    const hour = Number(clock[1]) % 12 + (clock[3].toLowerCase() === 'p' ? 12 : 0);
    return `${String(hour).padStart(2,'0')}:${clock[2] ?? '00'}`;
  }
  const hour = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(message);
  return hour ? `${hour[1].padStart(2,'0')}:${hour[2]}` : undefined;
}

function matchedService(message:string, services:Service[]) {
  const key = (value:string) => ` ${catalogKey(value).replace(/\b([a-z]{4,})s\b/g,'$1')} `;
  const text=key(message);
  const candidates=services.map(service=>{
    const name=key(service.name);
    const parts=service.name.split(/[/&]/).map(key);
    const score=text.includes(name) ? 100+name.length : Math.max(0,...parts.filter(part=>part.trim().length>=4&&text.includes(part)).map(part=>part.length));
    return {service,score};
  }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score);
  return candidates[0] && candidates[0].score !== candidates[1]?.score ? candidates[0].service : undefined;
}

function suppliedContact(message:string) {
  const match = /^\s*(?:name\s*:\s*|my name is\s+|(?:ako si|ang pangalan ko ay)\s+)?([\p{L}\p{M}][\p{L}\p{M} .’'-]{1,99}?)\s*(?:,|\n| - |\s)\s*(?:(?:phone|number|mobile|contact(?: number)?)\s*:\s*)?(\+?\d[\d ()-]{5,28}\d)\s*$/iu.exec(message);
  if (!match) return null;
  return {customer_name:match[1].trim(),customer_phone:match[2].trim(),customer_email:null};
}

export async function messengerBookingTurn(business:Business, message:string, services:Service[], prior:BookingProgress|null):Promise<BookingTurn|null> {
  if (separateTopic.test(message)) return null;
  if (/\b(?:don't|do not|ayoko|huwag|wag|either|or)\b/i.test(message)) return null;
  const local = DateTime.now().setZone(business.timezone);
  const newDate = requestedDate(message,local), newTime = requestedTime(message);
  const named = matchedService(message,services), contact = prior?.next==='contact' ? suppliedContact(message) : null;
  const explicit = messengerBookingRequest(message) || !!prior && serviceList.test(message) && availabilityWords.test(message);
  const shortFollowUp = message.length<90 && (newDate || newTime || named && catalogKey(message).split(' ').length<7);
  if (!explicit && !(prior && (contact || shortFollowUp))) return null;

  const currentLanguage=messengerBookingLanguage(message);
  const clearlyEnglish=/\b(?:can i|could i|i would|i want|please|tomorrow|today|which)\b/i.test(message);
  const language:BookingProgress['language']=currentLanguage==='fil'||(!clearlyEnglish&&prior?.language==='fil')?'fil':'en';
  const fil=language==='fil';
  if (!services.length || business.hours_verified===false) return {progress:null,text:fil
    ?'Kailangan pang kumpirmahin ng team ang schedule para makapag-book dito. Puwede kitang tulungan sa services o hanapan ng available na agent.'
    :'The team still needs to confirm its booking calendar. I can help you with services or look for an available agent.'};

  const date=newDate??prior?.date;
  const time=newTime??(newDate&&newDate!==prior?.date||named&&named.name!==prior?.service ? undefined : prior?.time);
  const reuseService=!explicit||!bookingWords.test(message)||/\b(?:it|that service|same service|same one|iyan|iyon|yun)\b/i.test(message);
  const service=named??(reuseService?services.find(item=>item.name===prior?.service):undefined);
  const state={language,date,service:service?.name,time};
  const shownDate=date?DateTime.fromISO(date,{zone:business.timezone}).setLocale(fil?'fil':'en').toFormat('ccc, MMM d'):undefined;
  const displayTime=(value:string)=>DateTime.fromISO(value,{zone:'UTC'}).toFormat('h:mm a');
  const displayTimes=(times:string[])=>times.slice(0,3).map(displayTime).join(', ');

  if (!service && !date) return {progress:{...state,next:'service'},text:fil
    ?'Anong service at araw ang gusto mong i-book?'
    :'What service and day would you like to book?'};
  if (!date) return {progress:{...state,next:'date'},text:fil
    ?`Anong araw mo gustong i-book ang ${service!.name}?`
    :`What day would you like to book ${service!.name}?`};

  const list=serviceList.test(message) && !named && (!service || availabilityWords.test(message));
  if (!service&&!list) return {progress:{...state,next:'service'},text:fil
    ?`Anong service ang gusto mong i-book para sa ${shownDate}? Iche-check ko ang available na oras.`
    :`Which service would you like to book for ${shownDate}? I can check the available times.`};
  const checking=service && !list ? [service] : services;
  const {offers}=await availableSlotsForServices(business,date,checking);
  if (!offers) return {progress:{...state,date:undefined,time:undefined,next:'date'},text:fil
    ?'Anong ibang araw ang puwede sa iyo? Puwede akong mag-check hanggang 60 araw mula ngayon.'
    :'What other date works for you? I can check up to 60 days ahead.'};
  const available=offers.filter(offer=>offer.available_times.length);
  if (!available.length) return {progress:{...state,time:undefined,next:'date'},text:fil
    ?`Wala akong nakitang available na oras${service&&!list?' para sa '+service.name:''} sa ${shownDate}. Anong ibang araw ang puwede sa iyo?`
    :`I found no openings${service&&!list?' for '+service.name:''} on ${shownDate}. What other day works for you?`};

  if (!service || list) {
    const options=available.slice(0,8).map(offer=>`- ${offer.service}`).join('\n');
    return {progress:{...state,service:undefined,next:'service'},text:fil
      ?`Heto ang may available na oras sa ${shownDate}:\n\n${options}\n\nAlin ang gusto mong i-book?`
      :`These services have openings on ${shownDate}:\n\n${options}\n\nWhich would you like to book?`};
  }

  const times=available[0].available_times;
  if (!time || !times.includes(time)) {
    const minutesSinceMidnight=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3));
    const distance=(clock:string)=>Math.abs(minutesSinceMidnight(clock)-minutesSinceMidnight(time!));
    const preferred=time ? [...times].sort((a,b)=>distance(a)-distance(b)) : times;
    const unable=time ? (fil?`Unavailable ang ${displayTime(time)} para sa booking na ito. `:`${displayTime(time)} is unavailable for this appointment. `) : '';
    return {progress:{...state,time:undefined,next:'time'},text:unable+(fil
      ?`Para sa ${service.name} sa ${shownDate}, puwede ang ${displayTimes(preferred)} (${business.timezone}). Anong oras ang gusto mo?`
      :`For ${service.name} on ${shownDate}, I can offer ${displayTimes(preferred)} (${business.timezone}). Which time works for you?`)};
  }

  if (contact) {
    const values:BookingValues={...contact,service_name:service.name,date,start_time:time,staff_name:null};
    if (!('error' in bookingContact(values))) {
      const review={id:randomUUID(),values,language};
      return {text:messengerBookingReviewText(review,business,service.price===null),progress:null,review};
    }
  }
  return {progress:{...state,next:'contact'},text:fil
    ?`Available ang ${service.name} sa ${shownDate}, ${displayTime(time)} (${business.timezone}). I-send ang pangalan at phone number mo para ma-review mo ang booking.`
    :`${service.name} is available on ${shownDate} at ${displayTime(time)} (${business.timezone}). Send your name and phone number to review the booking.`};
}
