import type {WebsiteKnowledgePage} from './website-knowledge';
import type {PreviewProduct} from './preview-catalog';
import type {WebsiteBusinessFact} from './website-business';
import type {WebsiteCoverage} from './website-extract';

export type ImportQuestion={id:string;question:string;kind:'clarify'|'conflict';options?:string[]};
export type ImportDraft={
 business:{name:string|null;description:string|null;open_time:string|null;close_time:string|null;open_days:number[];timezone:string|null};
 services:{name:string;description:string;duration_minutes:number|null;price:number|null;currency:string|null;price_mode:'exact'|'starts_at'|'range'|'upon_assessment'|'variable'|'not_provided';duration_mode:'exact'|'estimated'|'range'|'varies'|'not_provided';price_text:string;duration_text:string}[];
 staff:{name:string;schedule:{day:number;start:string;end:string}[]}[];
 faqs:{question:string;answer:string}[];
 questions:ImportQuestion[];
 warnings:string[];
 websiteKnowledge?:WebsiteKnowledgePage[];
 websiteFacts?:WebsiteBusinessFact[];
 products?:PreviewProduct[];
 websiteCoverage?:WebsiteCoverage;
};
const nameKey=(s:string)=>s.trim().toLocaleLowerCase('en-US');
const priceModes=['exact','starts_at','range','upon_assessment','variable','not_provided'] as const;
const durationModes=['exact','estimated','range','varies','not_provided'] as const;
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const blankDraft=():ImportDraft=>({business:{name:null,description:null,open_time:null,close_time:null,open_days:[],timezone:null},services:[],staff:[],faqs:[],questions:[],warnings:[]});
function cleanText(value:unknown,max:number){return typeof value==='string'?value.trim().slice(0,max):'';}
function array(value:unknown):unknown[]{return Array.isArray(value)?value:[];}
function rec(value:unknown):Record<string,any>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,any>:{};}
export function validateImport(raw:unknown):ImportDraft{
 const source=rec(raw),out=blankDraft(),b=rec(source.business);
 out.business.name=cleanText(b.name,100)||null;
 out.business.description=typeof b.description==='string'?cleanText(b.description,1000):null;
 out.business.open_time=timePattern.test(b.open_time)?b.open_time:null;
 out.business.close_time=timePattern.test(b.close_time)?b.close_time:null;
 out.business.open_days=[...new Set(array(b.open_days).filter((d):d is number=>typeof d==='number'&&Number.isInteger(d)&&d>=1&&d<=7))].sort((a,b)=>a-b);
 if(out.business.open_time&&out.business.close_time&&out.business.close_time<=out.business.open_time){out.business.open_time=null;out.business.close_time=null;out.warnings.push('Opening hours not applied because the closing time is before opening time.');}
 const timezone=cleanText(b.timezone,60);
 if(timezone)try{new Intl.DateTimeFormat('en-US',{timeZone:timezone});out.business.timezone=timezone;}catch{out.warnings.push('Unrecognized timezone in source.');}
 const names=new Set<string>();
 for(const val of array(source.services).slice(0,80)){
  const v=rec(val),name=cleanText(v.name,90),description=cleanText(v.description,350),duration=Number(v.duration_minutes),price=Number(v.price),key=nameKey(name);
  if(name.length<2||names.has(key))continue;names.add(key);
  const safeDuration=typeof v.duration_minutes==='number'&&Number.isInteger(duration)&&duration>=15&&duration<=240&&duration%15===0?duration:null;
  const safePrice=typeof v.price==='number'&&Number.isFinite(price)&&price>=0&&price<=9999999?price:null;
  const pm=priceModes.includes(v.price_mode)?v.price_mode:(safePrice!==null?'exact':'not_provided');
  const dm=durationModes.includes(v.duration_mode)?v.duration_mode:(safeDuration!==null?'exact':'not_provided');
  out.services.push({name,description,duration_minutes:safeDuration,price:safePrice,currency:typeof v.currency==='string'&&Intl.supportedValuesOf('currency').includes(v.currency)?v.currency:null,price_mode:pm,duration_mode:dm,price_text:cleanText(v.price_text,140),duration_text:cleanText(v.duration_text,140)});
  // Missing prices or uncertain durations are VALID informational service data.
  // They are NOT converted into free services or invented 30-minute bookable slots.
 }
 const staffNames=new Set<string>();
 for(const val of array(source.staff).slice(0,50)){
  const v=rec(val),name=cleanText(v.name,90),key=nameKey(name);if(name.length<2||staffNames.has(key))continue;staffNames.add(key);
  const seenDays=new Set<number>();const schedule:{day:number;start:string;end:string}[]=[];
  for(const item of array(v.schedule).slice(0,7)){
   const s=rec(item),day=Number(s.day),start=cleanText(s.start,5),end=cleanText(s.end,5);
   if(Number.isInteger(day)&&day>=1&&day<=7&&timePattern.test(start)&&timePattern.test(end)&&start<end&&!seenDays.has(day)){schedule.push({day,start,end});seenDays.add(day);}
  }
  out.staff.push({name,schedule});
  // No recurring schedule is valid; leave staff unscheduled until owner sets real hours.
 }
 const questionsSeen=new Set<string>();
 for(const val of array(source.faqs).slice(0,80)){
  const v=rec(val),question=cleanText(v.question,250),answer=cleanText(v.answer,1500);const key=nameKey(question);
  if(question.length>=4&&answer.length>=2&&!questionsSeen.has(key)){out.faqs.push({question,answer});questionsSeen.add(key);}
 }
 for(const q of array(source.questions).slice(0,3)){
  const o=rec(q),question=cleanText(o.question,240),id='source:'+cleanText(o.id,70).replace(/[^a-zA-Z0-9_-]/g,'');
  if(question.length>=10&&id.length>7&&!out.questions.some(x=>x.id===id))out.questions.push({id,question,kind:'clarify'});
 }
 out.warnings.push(...array(source.warnings).slice(0,12).map(s=>cleanText(s,240)).filter(Boolean));
 for(const service of out.services)if(service.price!==null&&!service.currency)out.warnings.push(`Currency for ${service.name} is unknown; confirm it before offering a price.`);
 if(out.services.length===0&&out.staff.length===0&&out.faqs.length===0&&!out.business.description&&!out.business.open_days.length&&!out.business.open_time){
  out.questions.push({id:'source:no-data',kind:'clarify',question:'I could not find any usable services, schedules, business hours or FAQs. Please describe what to import or upload a clearer file.'});
 }
 return out;
}

export function isBookableImport(s:ImportDraft["services"][number]){return s.price_mode==='exact'&&s.duration_mode==='exact'&&s.duration_minutes!==null&&s.price!==null&&!!s.currency;}

export function serviceDraftForBooking(service:ImportDraft['services'][number]){
 return {...service,duration_minutes:service.duration_mode==='exact'?service.duration_minutes:null,
  price:service.price_mode==='exact'?service.price:null};
}

