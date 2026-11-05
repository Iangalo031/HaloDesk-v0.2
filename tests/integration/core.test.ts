import {describe,it,expect,vi} from 'vitest';
import {monthCalendar} from '@/lib/calendar';
import {validateImport,isBookableImport} from '@/lib/import-draft';
import {verifiedFacts,renderVerifiedReply} from '@/lib/verified-facts';
import {renderPreviewReply} from '@/lib/preview-reply';
import {validatePublicWebsiteUrl,isPublicIPv4} from '@/lib/website-safety';
import {boundedJson,isSameOrigin} from '@/lib/request-security';
import {bookingIntent,confirmedBooking} from '@/lib/booking-confirmation';
import {extractUpload} from '@/lib/file-extract';
import {preparePhotos} from '@/lib/photo-extract';
import ExcelJS from 'exceljs';
import {readFileSync} from 'node:fs';
import {validateOfficeArchive} from '@/lib/archive-safety';
function draft(service:any={}){return validateImport({business:{name:'Source business'},services:[{name:'Consultation',price:null,duration_minutes:null,...service}],faqs:[],staff:[]});}
describe('source facts and security boundaries',()=>{
 it('never converts missing price, duration or currency into a bookable service',()=>{
  for(const source of [{},{price:0},{price:100,duration_minutes:30},{price:100,duration_minutes:30,currency:'ZZZ'},{price:100,duration_minutes:30,currency:'PHP',price_mode:'starts_at'}])expect(isBookableImport(draft(source).services[0])).toBe(false);
  expect(isBookableImport(draft({price:0,duration_minutes:30,currency:'PHP'}).services[0])).toBe(true);
 });
 it('renders only server-known facts, rejects invented IDs, and never claims preview availability',()=>{
  const facts=verifiedFacts(draft({price:100,duration_minutes:30,currency:'PHP'}));
  expect(renderVerifiedReply(facts,[8888],false,'facts')).toContain('don’t have verified');
  const reply=renderVerifiedReply(facts,[1],false,'facts');expect(reply).toContain('PHP 100');expect(reply).not.toContain('8888');
  expect(renderVerifiedReply(facts,[1],false,'booking')).toContain('cannot check live availability');
  expect(renderVerifiedReply(facts,[],false,'human')).toContain('No staff member has been contacted');
 });
 it('localizes reviewed facts while rejecting fabricated numbers and model-generated URLs',()=>{
  const facts=[{id:1,text:'Returns within 14 days.'}];
  const pick={fact_ids:[1],needs_staff:false,intent:'facts',language:'fil'};
  expect(renderPreviewReply(facts,[],null,{...pick,localized_text:'Puwede po kayong mag-return sa loob ng 14 araw.'}).reply).toContain('14 araw');
  expect(renderPreviewReply(facts,[],null,{...pick,localized_text:'Puwede po sa loob ng 30 araw.'}).reply).toBe('Returns within 14 days.');
  expect(renderPreviewReply(facts,[],null,{...pick,localized_text:'Tingnan ang https://unknown.com.'}).reply).toBe('Returns within 14 days.');
  expect(renderPreviewReply(facts,[],null,{...pick,language:'other',localized_text:'Les retours sont possibles dans un délai de 14 jours.'}).reply).toContain('14 jours');
 });
 it('blocks Facebook direct and redirect targets plus encoded/private IP addresses',()=>{
  for(const u of ['https://m.facebook.com/my-page','https://fb.me/hello','http://0x7f000001','http://2130706433','https://a.local','http://[::ffff:127.0.0.1]','https://user:pass@shop.com'])expect(()=>validatePublicWebsiteUrl(u)).toThrow();
  for(const ip of ['0.0.0.1','127.0.0.1','192.168.1.1','100.64.0.2','169.254.169.254','224.0.0.1'])expect(isPublicIPv4(ip)).toBe(false);
 });
 it('enforces actual streamed bytes without trusting content-length and rejects cross-site forms',async()=>{
  await expect(boundedJson(new Request('https://halodesk.test',{method:'POST',body:JSON.stringify({value:'x'.repeat(500)})}),100)).rejects.toMatchObject({status:413});
  expect(isSameOrigin(new Request('https://halodesk.test',{headers:{'sec-fetch-site':'cross-site'}}))).toBe(false);
  expect(isSameOrigin(new Request('https://halodesk.test',{headers:{origin:'https://evil.test'}}))).toBe(false);
 });
 it('allows a development loopback alias only on the same port with browser origin proof',()=>{
  const request=(origin:string,site='same-origin')=>new Request('http://localhost:3000/api/preview',{headers:{origin,'sec-fetch-site':site}});
  vi.stubEnv('NODE_ENV','development');
  try{
   expect(isSameOrigin(request('http://127.0.0.1:3000'),true)).toBe(true);
   expect(isSameOrigin(request('http://127.0.0.1:3001'),true)).toBe(false);
   expect(isSameOrigin(request('http://127.0.0.1:3000','cross-site'),true)).toBe(false);
   vi.stubEnv('NODE_ENV','production');
   expect(isSameOrigin(request('http://127.0.0.1:3000'),true)).toBe(false);
  }finally{vi.unstubAllEnvs();}
 });
 it('binds booking confirmation to business, session and a signed short-lived token',async()=>{
  process.env.ADMIN_SESSION_SECRET='local-test-secret-'.repeat(4);
  const values={service_name:'Consultation',date:'2027-01-05',start_time:'10:00',customer_name:'Test Customer',customer_phone:'09123456789',customer_email:null};
  const token=await bookingIntent('business-a','session-a',values);
  expect(await confirmedBooking(token,'business-a','session-a')).toEqual(values);
  expect(await confirmedBooking(token,'business-b','session-a')).toBeNull();
  expect(await confirmedBooking(token,'business-a','session-b')).toBeNull();
  expect(await confirmedBooking(token+'changed','business-a','session-a')).toBeNull();
 });
});
describe('real upload parsers',()=>{
 it('extracts TXT, CSV and XLSX cell contents',async()=>{
  const text=await extractUpload(new File(['Service,Price,Currency\nConsultation,500,PHP'], 'menu.csv'));expect(text.text).toContain('500,PHP');
  const wb=new ExcelJS.Workbook();wb.addWorksheet('Menu').addRows([['Service','Price','Currency'],['Cleaning',1200,'PHP']]);
  const bytes=await wb.xlsx.writeBuffer();const result=await extractUpload(new File([bytes as ArrayBuffer],'menu.xlsx'));expect(result.text).toContain('Cleaning | 1200 | PHP');
 });
 it('extracts real DOCX and selectable-text PDF contents',async()=>{
  for(const format of ['docx','pdf']){const result=await extractUpload(new File([readFileSync('tests/fixtures/menu.'+format)],'menu.'+format));expect(result.text).toContain('Consultation costs PHP 500');}
 });
 it('rejects unsupported legacy and spoofed binary formats',async()=>{
  for(const filename of ['menu.doc','menu.xls','menu.exe','menu.pdf','menu.xlsx'])await expect(extractUpload(new File(['not a real binary document'],filename))).rejects.toThrow();
  await expect(preparePhotos([new File(['this is not an image file'],'fake.png')])).rejects.toThrow();
 });
 it('rejects ZIP decompression bombs before Office parsers',async()=>{
  // ExcelJS emits a real ZIP; repetitive content exceeds the extraction compression ratio.
  const wb=new ExcelJS.Workbook();const sheet=wb.addWorksheet('Data');sheet.addRow(['x'.repeat(500_000)]);
  const bytes=Buffer.from(await wb.xlsx.writeBuffer());
  await expect(validateOfficeArchive(bytes)).rejects.toThrow('safe extraction limits');
 });
});

describe('appointment calendar',()=>{it('includes every day in long months, leap years and year boundaries',()=>{for(const [year,month,days] of [[2026,0,31],[2026,10,30],[2028,1,29],[2027,1,28],[2026,11,31]]){const grid=monthCalendar(year,month);expect(grid.length%7).toBe(0);expect(grid.filter(d=>d.same).map(d=>d.day)).toEqual(Array.from({length:days},(_,i)=>i+1));}});});
