import type {ImportDraft} from './import-draft';
export type VerifiedFact={id:number;text:string;serviceName?:string};
export function verifiedFacts(d:ImportDraft):VerifiedFact[]{
 const facts:VerifiedFact[]=[];const b=d.business;
 const add=(text:string,serviceName?:string)=>facts.push({id:facts.length,text,...(serviceName?{serviceName}:{})});
 if(b.name)add(`Business: ${b.name}.`);
 if(b.description)add(b.description);
 if(b.open_time&&b.close_time&&b.open_days.length)add(`Opening hours: ${b.open_time}–${b.close_time}; ${b.open_days.map(n=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][n-1]).join(', ')}${b.timezone?'; '+b.timezone:'; timezone not verified'}. These are opening hours, not appointment availability.`);
 for(const s of d.services){
  const price=s.price_mode==='exact'&&s.price!==null&&s.currency?`${s.currency} ${s.price}`:s.price_text||'price not verified';
  const duration=s.duration_mode==='exact'&&s.duration_minutes!==null?`${s.duration_minutes} minutes`:s.duration_text||'duration not verified';
  add(`${s.name}: ${s.description? s.description+'. ':''}${price}; ${duration}.`,s.name);
 }
 for(const f of d.faqs)add(`${f.question} ${f.answer}`);
 for(const s of d.staff)add(`Staff member: ${s.name}. Appointment availability must be checked with the business.`);
 return facts;
}
