import type {ImportDraft} from './import-draft';
import {checkedReplyText,receptionistRedirect} from './receptionist-style';
export type VerifiedFact={id:number;text:string};
export function verifiedFacts(d:ImportDraft):VerifiedFact[]{
 const text:string[]=[];const b=d.business;
 if(b.name)text.push(`Business: ${b.name}.`);
 if(b.description)text.push(b.description);
 if(b.open_time&&b.close_time&&b.open_days.length)text.push(`Opening hours: ${b.open_time}–${b.close_time}; ${b.open_days.map(n=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][n-1]).join(', ')}${b.timezone?'; '+b.timezone:'; timezone not verified'}. These are opening hours, not appointment availability.`);
 for(const s of d.services){
  const price=s.price_mode==='exact'&&s.price!==null&&s.currency?`${s.currency} ${s.price}`:s.price_text||'price not verified';
  const duration=s.duration_mode==='exact'&&s.duration_minutes!==null?`${s.duration_minutes} minutes`:s.duration_text||'duration not verified';
  text.push(`${s.name}: ${s.description? s.description+'. ':''}${price}; ${duration}.`);
 }
 for(const f of d.faqs)text.push(`${f.question} ${f.answer}`);
 for(const s of d.staff)text.push(`Staff member: ${s.name}. Appointment availability must be checked with the business.`);
 return text.map((text,id)=>({id,text}));
}
export function renderVerifiedReply(facts:VerifiedFact[],ids:unknown,needsStaff:boolean,intent:string,localization?:{language:unknown;text:unknown}){
 if(intent==='booking')return 'This preview cannot check live availability or create appointments. Please contact the business to confirm a time.';
 if(intent==='human')return 'This is a private preview. No staff member has been contacted. Use the owner inbox for live customer conversations.';
 if(intent==='greeting')return 'Hello! Ask me about the business details you reviewed. I will refer unknown details to the business.';
 const selected=Array.isArray(ids)?[...new Set(ids.filter((id):id is number=>Number.isInteger(id)))].slice(0,4):[];
 const original=selected.map(id=>facts.find(f=>f.id===id)?.text).filter(Boolean).join('\n\n');
 const answer=original&&(checkedReplyText(localization?.text,original)||original);
 const unknown=localization?.language==='fil'?'Wala pa po akong kumpirmadong detalye tungkol diyan. Pakikumpirma po sa staff ng negosyo.':'I don’t have verified information for that. Please check with the business directly.';
 return answer?(answer+(needsStaff?'\n\n'+unknown:'')):unknown;
}

export function renderChatFallback(intent:unknown,fields:unknown,language:unknown,businessName?:string){
 const redirect=receptionistRedirect(intent,language,businessName);
 if(redirect)return redirect;
 if(intent==='greeting')return language==='fil'?'Kumusta! Maaari kitang tulungan sa mga na-verify na detalye ng negosyo at appointment.':'Hello! I can help with verified business information and appointments.';
 if(intent==='collect_booking'){
  const names:Record<string,string>=language==='fil'?{service:'serbisyo',date:'petsa',time:'gustong oras',name:'pangalan',phone:'contact number'}:{service:'service',date:'date',time:'preferred time',name:'name',phone:'contact number'};
  const requested=Array.isArray(fields)?[...new Set(fields.filter((f):f is string=>typeof f==='string'&&f in names))].slice(0,5):[];
  if(requested.length)return language==='fil'?`Para sa appointment, pakibigay ang ${requested.map(f=>names[f]).join(', ')}. Wala pang booking hangga’t hindi nakukumpirma sa susunod na hakbang.`:`To help with your appointment, please provide your ${requested.map(f=>names[f]).join(', ')}. Nothing is booked until you confirm the booking review.`;
 }
 return language==='fil'?'Wala akong na-verify na detalye para diyan. Pakikumpirma sa staff ng negosyo.':'I don’t have verified information for that. Please check with the business staff directly.';
}
