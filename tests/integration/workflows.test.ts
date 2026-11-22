import {beforeAll,afterAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {DateTime} from 'luxon';
import {renderToStaticMarkup} from 'react-dom/server';
const fixture=vi.hoisted(()=>({sql:null as any,cookie:'',adminCookie:'',nextResponse:null as any,calls:0,productSnapshot:[] as import('@/lib/preview-catalog').PreviewProduct[],businessPages:[] as import('@/lib/website-business').WebsiteBusinessPage[],lastAI:null as any,lastAISignal:undefined as AbortSignal|undefined,TimeoutError:class extends Error{}}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql,findBusiness:async(slug:string)=>(await fixture.sql`SELECT * FROM businesses WHERE slug=${slug} AND active=true`)[0]||null,getServices:async(id:string)=>fixture.sql`SELECT * FROM services WHERE business_id=${id} AND active=true ORDER BY name`}));
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>name==='halodesk_owner_session'&&fixture.cookie?{value:fixture.cookie}:name==='halodesk_admin_v02'&&fixture.adminCookie?{value:fixture.adminCookie}:undefined})}));
vi.mock('openai',()=>({default:class {
 static APIConnectionTimeoutError=fixture.TimeoutError;
 responses={create:async(input:unknown,options?:{signal?:AbortSignal})=>{
  fixture.calls++;fixture.lastAI=input;fixture.lastAISignal=options?.signal;
  if(fixture.nextResponse instanceof Error)throw fixture.nextResponse;
  const response=Array.isArray(fixture.nextResponse)?fixture.nextResponse.shift():fixture.nextResponse;
  return typeof response==='function'?response(input):response;
 }};
}}));
vi.mock('@/lib/website-extract',()=>({extractWebsite:async(url:string)=>({text:fixture.businessPages.length?fixture.businessPages.map(page=>`PAGE: ${page.url}\n${page.text}`).join('\n'):'Studio One offers a consultation for PHP 500. A consultation takes 30 minutes. Our opening hours are Monday to Friday from 09:00 to 17:00. Catalog: Angge and Removed item.',source:url,pages:fixture.businessPages.length?fixture.businessPages.map(page=>page.url):[url],businessPages:fixture.businessPages,truncated:false,productLinks:[{label:'Angge',url:'https://studio-one.com/products/angge'}],products:fixture.productSnapshot})}));
import {makeToken} from '@/lib/auth';
import * as adminOwners from '@/app/api/admin/owners/route';
import * as adminBusiness from '@/app/api/admin/businesses/route';
import * as publicPreview from '@/app/api/preview/route';
import {GET as previewTestMode} from '@/app/api/preview/test-mode/route';
import {POST as previewChat} from '@/app/api/preview/chat/route';
import * as ownerImport from '@/app/api/owner/import/route';
import {POST as ownerBrain} from '@/app/api/owner/brain/route';
import * as ownerConversation from '@/app/api/owner/conversations/route';
import {PATCH as ownerSettings} from '@/app/api/owner/businesses/[slug]/route';
import * as ownerFaqs from '@/app/api/owner/faqs/route';
import * as ownerStaff from '@/app/api/owner/staff/route';
import {POST as ownerServiceSuggestions} from '@/app/api/owner/services/suggestions/route';
import {POST as addOwnerService} from '@/app/api/owner/services/route';
import {POST as enableWebsiteBooking} from '@/app/api/owner/booking-setup/route';
import * as ownerSummary from '@/app/api/owner/summaries/route';
import {POST as chat} from '@/app/api/chat/route';
import {GET as chatSession} from '@/app/api/chat/session/route';
import {GET as ownerInbox} from '@/app/api/owner/inbox/route';
import * as stockOwner from '@/app/api/owner/stock-alerts/route';
import {POST as stockPublic} from '@/app/api/chat/stock-alert/route';
import {offerStockAlert,registerStockAlert,cancelStockAlert,sendStockAlert} from '@/lib/stock-alerts';
import {makeOwnerToken} from '@/lib/owner-auth';
import {createBooking,availableSlots,rescheduleBooking,cancelBooking} from '@/lib/booking';
import {suggestedBookingDuration,websiteServiceReviewKey} from '@/lib/booking-setup';
import {learnFromNewStaffReply} from '@/lib/learning';
import {validateImport} from '@/lib/import-draft';
import {websitePassages} from '@/lib/website-knowledge';
import {hashToken,rateLimit} from '@/lib/request-security';
import {readBrainSummary} from '@/lib/business-brain';
import OwnerBusinessPage from '@/app/owner/[slug]/page';
let pg:PGlite,business:any,other:any,owner:any,previewCookie='';
function op(strings:TemplateStringsArray,...values:any[]){const text=strings.reduce((a,s,i)=>a+s+(i<values.length?'$'+(i+1):''),'');return {text,values,catch(reject:any){return pg.query(text,values).then(r=>r.rows).catch(reject);},then(resolve:any,reject:any){return pg.query(text,values).then(r=>r.rows).then(resolve,reject);}};}
const extracted=()=>validateImport({business:{name:'Studio One',description:'Consultation studio',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5]},services:[{name:'Consultation',description:'General consultation',duration_minutes:30,price:500,currency:'PHP',price_mode:'exact',duration_mode:'exact'}],faqs:[],staff:[],questions:[],warnings:[]});
function json(path:string,data:any,method='POST',cookie=''){return new Request('https://halodesk.test'+path,{method,headers:{origin:'https://halodesk.test','Content-Type':'application/json',cookie},body:JSON.stringify(data)});}
function completed(data:unknown,output:unknown[]=[]){return {status:'completed',output_text:JSON.stringify(data),output};}
function ai(data:any){
 fixture.nextResponse=(request:any)=>completed(request.text.format.name.startsWith('clinic_reception')
   ?{clinic_route:'reception',reply_language:'fil',...data}
   :data);
}
function clinicAction(request:any){
 expect(request.text.format.name).toBe('clinic_reception');
 expect(request.tools).toBeUndefined();
 return completed({clinic_route:'action',reply_language:'en',parts:[]});
}
async function signIn(){fixture.cookie=await makeOwnerToken(owner);}
beforeAll(async()=>{
 process.env.ADMIN_SESSION_SECRET='test-session-secret-for-ephemeral-db-only-123456789';process.env.OPENAI_API_KEY='test-not-a-real-key';process.env.DATABASE_URL='test-only';process.env.HALODESK_PUBLIC_PREVIEW_ENABLED='true';
 delete process.env.RESEND_API_KEY;delete process.env.HALODESK_LEARNING_AUTO_APPROVE;
 pg=new PGlite({extensions:{btree_gist,pgcrypto}});
 for(const file of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql','migrate-v0.7.sql','migrate-v0.8.4.sql','migrate-v0.9.4.sql','migrate-v0.9.5.sql','migrate-v0.9.11.sql','migrate-v0.9.13.sql','migrate-v0.9.14.sql','migrate-v0.9.25.sql','migrate-v0.9.27.sql','migrate-v0.9.28.sql','migrate-v0.9.33.sql','migrate-v0.9.34.sql','migrate-v0.9.35.sql','migrate-v0.9.36.sql'])await pg.exec(readFileSync('db/'+file,'utf8'));
 const sql:any=op;sql.transaction=async(queries:any[])=>pg.transaction(async tx=>{const out=[];for(const q of queries)out.push((await tx.query(q.text,q.values)).rows);return out;});fixture.sql=sql;
 business=(await sql`SELECT * FROM businesses WHERE slug='demo-dental'`)[0];
 other=(await sql`INSERT INTO businesses(slug,name) VALUES('other-tenant','Other tenant') RETURNING *`)[0];
 owner=(await sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES('owner@example.com','Test owner','not-used-for-token-tests',false) RETURNING *`)[0];
 await sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${business.id})`;
},30000);
afterAll(async()=>{await pg?.close();});
beforeEach(()=>{fixture.cookie='';fixture.adminCookie='';fixture.calls=0;fixture.productSnapshot=[];fixture.businessPages=[];fixture.lastAI=null;ai(extracted());});
describe('tenant membership and review gates using real SQL',()=>{
 it('renders real workspace metrics and protects other tenants’ dashboard data',async()=>{
  const sql=fixture.sql,session=randomUUID(),outside=randomUUID(),aiSession=randomUUID(),appointmentId=randomUUID();
  const params=Promise.resolve({slug:business.slug});
  await expect(OwnerBusinessPage({params})).rejects.toThrow('NEXT_REDIRECT');
  await signIn();
  await expect(OwnerBusinessPage({params:Promise.resolve({slug:other.slug})})).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');

  try{
   await sql`INSERT INTO chat_controls(business_id,session_id,mode) VALUES(${business.id},${session},'human'),(${other.id},${outside},'human')`;
   await sql`INSERT INTO messages(business_id,session_id,role,content) VALUES
     (${business.id},${session},'user','Waiting for my dental consultation'),
     (${other.id},${outside},'user','Another business private message'),
     (${business.id},${aiSession},'assistant','A verified AI reply')`;
   const start=DateTime.now().setZone(business.timezone).startOf('day').plus({hours:11});
   const service=(await sql`SELECT id,name FROM services WHERE business_id=${business.id} ORDER BY name LIMIT 1`)[0];
   const staff=(await sql`SELECT id FROM staff_members WHERE business_id=${business.id} ORDER BY id LIMIT 1`)[0];
   await sql`INSERT INTO appointments(id,business_id,service_id,staff_id,starts_at,ends_at,customer_name,customer_phone)
     VALUES(${appointmentId},${business.id},${service.id},${staff.id},${start.toUTC().toISO()}::timestamptz,${start.plus({minutes:30}).toUTC().toISO()}::timestamptz,'Workspace test customer','09123456789')`;
   const html=renderToStaticMarkup(await OwnerBusinessPage({params}));
   expect(html).toContain('Waiting for my dental consultation');
   expect(html).not.toContain('Another business private message');
   expect(html).toContain(service.name);
   expect(html).toMatch(/Appointments today<\/span><strong>1<\/strong>/);
   expect(html).toMatch(/AI conversations today<\/span><strong>1<\/strong>/);
   expect(html).toContain('href="/owner/demo-dental/brain"');
   expect(html).toContain('href="/owner/demo-dental/settings"');
  }finally{
   await sql`DELETE FROM appointments WHERE id=${appointmentId}`;
   await sql`DELETE FROM messages WHERE session_id IN (${session},${outside},${aiSession})`;
   await sql`DELETE FROM chat_controls WHERE session_id IN (${session},${outside})`;
  }
 });
 it('creates businesses without invented services or verified placeholder hours',async()=>{
  fixture.adminCookie=await makeToken();const response=await adminBusiness.POST(json('/api/admin/businesses',{slug:'new-empty-business',name:'New empty business',category:'Studio'}));expect(response.status).toBe(200);
  const b=(await fixture.sql`SELECT * FROM businesses WHERE slug='new-empty-business'`)[0];expect(b.hours_verified).toBe(false);
  expect((await fixture.sql`SELECT 1 FROM services WHERE business_id=${b.id}`).length).toBe(0);
 });
 it('denies anonymous access and a valid owner of another business',async()=>{
  expect((await ownerConversation.GET(new Request('https://halodesk.test/api/owner/conversations?slug=demo-dental&session_id='+randomUUID()))).status).toBe(403);
  await signIn();expect((await ownerImport.GET(new Request('https://halodesk.test/api/owner/import?slug=other-tenant'))).status).toBe(403);
 });
 it('saves a receptionist category for the owner without verifying placeholder hours',async()=>{
  await signIn();
  const slug='makeup-profile-test';
  const [studio]=await fixture.sql`INSERT INTO businesses(slug,name,hours_verified,open_days)
   VALUES(${slug},'Maple Studio',false,'{}'::smallint[]) RETURNING id`;
  await fixture.sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${studio.id})`;
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%'`;
  try{
   const preferences='Use po when customers write in Tagalog.';
   const request=(target:string)=>ownerSettings(
    json('/api/owner/businesses/'+target,{section:'receptionist',category:'Makeup Artist',instructions:preferences},'PATCH'),
    {params:Promise.resolve({slug:target})},
   );
   expect((await request(other.slug)).status).toBe(403);
   expect((await request(slug)).status).toBe(200);
   const [saved]=await fixture.sql`SELECT category,instructions,hours_verified,open_days FROM businesses WHERE id=${studio.id}`;
   expect(saved).toMatchObject({category:'Makeup Artist',instructions:preferences,hours_verified:false,open_days:[]});
   ai({parts:[{text:'Anong occasion po ang hinahanap ninyo?',kind:'conversation',evidence_ids:[]}]});
   const reply=await chat(json('/api/chat',{slug,session_id:randomUUID(),message:'Hi!',receptionist_profile:'clinic'}));
   expect(reply.status).toBe(200);
   expect(fixture.lastAI.input[0].content).toContain('Receptionist preset: Beauty & makeup');
   expect(fixture.lastAI.input[0].content).not.toContain(preferences);
   expect(JSON.parse(fixture.lastAI.input[1].content).owner_preferences).toBe(preferences);
   expect(fixture.lastAI.tools).toEqual([]);
  }finally{await fixture.sql`DELETE FROM businesses WHERE id=${studio.id}`;}
 });
 it('stages an import without writing the catalog, then publishes only after owner confirmation',async()=>{
  await signIn();const form=new FormData();form.set('slug',business.slug);form.set('files',new File(['Consultation,PHP 500,30 minutes'], 'menu.csv'));
  const result=await ownerImport.POST(new Request('https://halodesk.test/api/owner/import',{method:'POST',headers:{origin:'https://halodesk.test'},body:form}));
  expect(result.status).toBe(200);const job=await result.json();expect(job.status).toBe('review');
  expect((await fixture.sql`SELECT 1 FROM services WHERE business_id=${business.id} AND name='Consultation'`).length).toBe(0);
  expect((await ownerImport.PATCH(json('/api/owner/import',{slug:business.slug,job_id:job.job_id,revision:job.revision,action:'finish'}))).status).toBe(400);
  const edit=await ownerImport.PATCH(json('/api/owner/import',{slug:business.slug,job_id:job.job_id,revision:job.revision,action:'edit',draft:job.preview}));expect(edit.status).toBe(200);const updated=await edit.json();
  expect((await ownerImport.PATCH(json('/api/owner/import',{slug:business.slug,job_id:job.job_id,revision:job.revision,action:'finish',confirmed:true}))).status).toBe(409);
  const applied=await ownerImport.PATCH(json('/api/owner/import',{slug:business.slug,job_id:job.job_id,revision:updated.revision,action:'finish',confirmed:true}));expect(applied.status).toBe(200);expect((await applied.json()).status).toBe('applied');
  expect((await fixture.sql`SELECT price,currency FROM services WHERE business_id=${business.id} AND name='Consultation'`)[0]).toMatchObject({price:'500.00',currency:'PHP'});
  expect((await fixture.sql`SELECT 1 FROM services WHERE business_id=${other.id}`).length).toBe(0);
 });
 it('requires approval for FAQ changes and scopes FAQ/staff updates to the owner tenant',async()=>{
  await signIn();const values={slug:business.slug,question:'Is parking available?',answer:'Parking has not been verified.'};
  expect((await ownerFaqs.POST(json('/api/owner/faqs',values))).status).toBe(400);
  expect((await ownerFaqs.POST(json('/api/owner/faqs',{...values,confirmed:true}))).status).toBe(200);
  const published=await (await ownerFaqs.GET(new Request('https://halodesk.test/api/owner/faqs?slug='+business.slug))).json();expect(published.faqs.some((f:any)=>f.question===values.question)).toBe(true);
  expect((await ownerFaqs.DELETE(json('/api/owner/faqs',{slug:other.slug,id:published.faqs[0].id},'DELETE'))).status).toBe(403);
  expect((await ownerStaff.POST(json('/api/owner/staff',{slug:business.slug,name:'New Staff',schedule:[{day:1,start:'09:00',end:'17:00'}]}))).status).toBe(200);
  expect((await fixture.sql`SELECT count(*)::int AS n FROM staff_hours WHERE business_id=${business.id} AND staff_id IN(SELECT id FROM staff_members WHERE name='New Staff')`)[0].n).toBe(1);
 });
 it('revokes and restores membership without deleting import audit history',async()=>{
  fixture.adminCookie=await makeToken();await signIn();
  const count=(await fixture.sql`SELECT count(*)::int AS n FROM import_jobs WHERE owner_user_id=${owner.id}`)[0].n;expect(count).toBeGreaterThan(0);
  expect((await adminOwners.DELETE(json('/api/admin/owners',{email:owner.email,slug:business.slug},'DELETE'))).status).toBe(200);
  expect((await ownerImport.GET(new Request('https://halodesk.test/api/owner/import?slug='+business.slug))).status).toBe(403);
  expect((await fixture.sql`SELECT count(*)::int AS n FROM import_jobs WHERE owner_user_id=${owner.id}`)[0].n).toBe(count);
  expect((await adminOwners.POST(json('/api/admin/owners',{action:'assign',email:owner.email,slug:business.slug}))).status).toBe(200);
 });
 it('cannot publish someone else’s import job or bypass a stale review',async()=>{
  await signIn();const rows=await fixture.sql`INSERT INTO import_jobs(business_id,owner_user_id,filename,draft) VALUES(${business.id},${owner.id},'test',${JSON.stringify(extracted())}::jsonb) RETURNING id`;
  expect((await ownerImport.PATCH(json('/api/owner/import',{slug:other.slug,job_id:rows[0].id,action:'finish',confirmed:true}))).status).toBe(403);
 });
});
describe('private real preview workflow with stubbed external AI and fetch',()=>{
 it('extracts, requires review, scopes its token, answers reviewed facts, rejects stale edits',async()=>{
  const response=await publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true}));expect(response.status).toBe(200);
  previewCookie=response.headers.get('set-cookie')!.split(';')[0];const draft=await response.json();expect(draft.reviewed).toBe(false);expect(draft.sources).toEqual(['https://studio-one.com/']);
  expect((await previewChat(json('/api/preview/chat',{message:'Price?'},'POST',previewCookie))).status).toBe(409);
  expect((await publicPreview.GET(new Request('https://halodesk.test/api/preview'))).status).toBe(401);
  const review=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',previewCookie));expect(review.status).toBe(200);
  ai({parts:[{text:'PHP 500 po ang consultation.',kind:'supported',evidence_ids:['F3']}]});
  const answer=await previewChat(json('/api/preview/chat',{message:'How much is consultation?'},'POST',previewCookie));expect(answer.status).toBe(200);expect((await answer.json()).reply).toContain('PHP 500');
  expect((await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',previewCookie))).status).toBe(409);
  expect((await fixture.sql`SELECT 1 FROM messages WHERE business_id=${other.id}`).length).toBe(0);
 });
 it('enforces source budget before calling AI and rejects forged origin',async()=>{
  expect((await publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:false}))).status).toBe(400);
  const bad=new Request('https://halodesk.test/api/preview',{method:'POST',headers:{origin:'https://bad.test'},body:'{}'});expect((await publicPreview.POST(bad)).status).toBe(403);
  const sql=fixture.sql;await sql`UPDATE rate_limits SET hits=5 WHERE key LIKE 'preview-source:%'`;
  expect((await publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true}))).status).toBe(429);expect(fixture.calls).toBe(0);
 });
});
describe('invited owner preview',()=>{
 afterEach(()=>vi.unstubAllEnvs());
 it('requires an invited owner, isolates the preview, and limits paid calls across requests',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  vi.stubEnv('HALODESK_OWNER_PREVIEW_ENABLED','true');
  vi.stubEnv('HALODESK_OWNER_BETA_EMAILS','');
  const sql=fixture.sql;
  await sql`DELETE FROM rate_limits WHERE key LIKE 'preview-%'`;
  const importSite=()=>publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true}));
  const anonymous=await importSite();
  expect(anonymous.status).toBe(401);expect((await anonymous.json()).code).toBe('PREVIEW_OWNER_REQUIRED');
  await signIn();
  const uninvited=await importSite();
  expect(uninvited.status).toBe(403);expect((await uninvited.json()).code).toBe('PREVIEW_BETA_REQUIRED');
  expect(fixture.calls).toBe(0);
  vi.stubEnv('HALODESK_OWNER_BETA_EMAILS','OWNER@example.com');
  const disabled=await previewTestMode();
  expect(await disabled.json()).toEqual({enabled:false,active:false});
  const testOff=await publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true,test_mode:true}));
  expect(testOff.status).toBe(403);
  expect(await testOff.json()).toMatchObject({code:'PREVIEW_TEST_DISABLED'});
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect((await importSite()).status).toBe(429);expect(fixture.calls).toBe(1);
  const read=()=>publicPreview.GET(new Request('https://halodesk.test/api/preview',{headers:{cookie}}));
  const another=(await sql`INSERT INTO owner_users(email,display_name,force_password_change) VALUES('another-beta@example.com','Other Owner',false) RETURNING *`)[0];
  fixture.cookie=await makeOwnerToken(another);
  expect((await read()).status).toBe(403);
  await signIn();expect((await read()).status).toBe(200);
  const review=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',cookie));
  expect(review.status).toBe(200);
  ai({parts:[{text:'PHP 500 po ang consultation.',kind:'supported',evidence_ids:['F3']}]});
  for(let i=0;i<10;i++){
   expect((await previewChat(json('/api/preview/chat',{message:'Price?'},'POST',cookie))).status).toBe(200);
  }
  const refused=await previewChat(json('/api/preview/chat',{message:'Price?'},'POST',cookie));
  expect(refused.status).toBe(429);
  const retryAfter=Number(refused.headers.get('retry-after'));
  expect(retryAfter).toBeGreaterThan(0);
  expect(retryAfter).toBeLessThanOrEqual(86400);
  expect(await refused.json()).toMatchObject({code:'PREVIEW_OWNER_LIMIT',retry_after_seconds:retryAfter});
  const [session]=await sql`SELECT requests,busy_until FROM preview_sessions WHERE token_hash=${hashToken(cookie.split('=')[1])}`;
  expect(session).toEqual({requests:10,busy_until:null});
  expect(fixture.calls).toBe(11);
 });
 it('gives the invited tester a separate bounded allowance after guest and ordinary owner usage',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  vi.stubEnv('HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED','true');
  vi.stubEnv('HALODESK_OWNER_PREVIEW_ENABLED','true');
  vi.stubEnv('HALODESK_OWNER_BETA_EMAILS','owner@example.com');
  vi.stubEnv('HALODESK_OWNER_PREVIEW_TEST_MODE','true');
  const sql=fixture.sql;
  await sql`DELETE FROM rate_limits WHERE key LIKE 'preview-%' OR key LIKE 'guest-preview-%' OR key LIKE 'owner-preview-%'`;
  const scan=(testMode=false)=>publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true,test_mode:testMode}));
  const guestStatus=await previewTestMode();
  expect(guestStatus.headers.get('cache-control')).toBe('no-store');
  expect(await guestStatus.json()).toEqual({enabled:true,active:false});
  const forgedTest=await scan(true);
  expect(forgedTest.status).toBe(401);
  expect(await forgedTest.json()).toMatchObject({code:'PREVIEW_OWNER_REQUIRED'});
  expect(fixture.calls).toBe(0);
  for(let i=0;i<2;i++)expect((await scan()).status).toBe(200);
  const denied=await scan();
  expect(denied.status).toBe(429);
  const retryAfter=Number(denied.headers.get('retry-after'));
  expect(retryAfter).toBeGreaterThan(0);
  expect(retryAfter).toBeLessThanOrEqual(3600);
  expect(await denied.json()).toMatchObject({code:'PREVIEW_GUEST_SCAN_LIMIT',retry_after_seconds:retryAfter});
  const guestBudget=await sql`SELECT hits FROM rate_limits WHERE key LIKE 'guest-preview-source:%'`;
  expect(guestBudget).toEqual([{hits:2}]);
  await sql`UPDATE rate_limits SET hits=5 WHERE key LIKE 'preview-source:%'`;
  await rateLimit('owner-preview-import:'+owner.id,1,86400);
  await signIn();
  expect(await (await previewTestMode()).json()).toEqual({enabled:true,active:true});
  for(let i=0;i<5;i++){
   const imported=await scan(true);
   expect(imported.status).toBe(200);
   expect(await imported.json()).toMatchObject({test_mode:true});
  }
  await sql`DELETE FROM rate_limits WHERE key=${'preview-source:owner:'+owner.id}`;
  const exhausted=await scan();
  expect(exhausted.status).toBe(429);
  expect(await exhausted.json()).toMatchObject({
   code:'PREVIEW_OWNER_LIMIT',error:expect.stringContaining('5 preview scans'),
  });
  expect(fixture.calls).toBe(7);
 });
});
describe('guest website preview',()=>{
 beforeEach(async()=>{
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  vi.stubEnv('HALODESK_OWNER_PREVIEW_ENABLED','true');
  vi.stubEnv('HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED','true');
  vi.stubEnv('HALODESK_OWNER_BETA_EMAILS','owner@example.com');
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'preview-%' OR key LIKE 'guest-preview-%' OR key LIKE 'owner-preview-%'`;
 });
 afterEach(()=>vi.unstubAllEnvs());
 const importSite=()=>publicPreview.POST(json('/api/preview',{url:'https://studio-one.com',consent:true}));
 it('keeps source-backed knowledge available for review if the import model times out',async()=>{
  const home='https://studio-one.com/',contact=home+'contact';
  fixture.businessPages=[
   {url:home,title:'Studio One',text:'Studio One offers photography sessions for commercial clients.'},
   {url:contact,title:'Contact',text:'For photography bookings email bookings@studio-one.com. Call (310) 555-0100.'},
  ];
  fixture.nextResponse=new fixture.TimeoutError();
  const imported=await importSite();
  expect(imported.status).toBe(200);
  expect(fixture.calls).toBe(1);
  expect(fixture.lastAISignal).toBeInstanceOf(AbortSignal);
  const data=await imported.json();
  expect(data).toMatchObject({partial_website_analysis:true,reviewed:false,sources:[home,contact]});
  expect(data.draft.websiteKnowledge).toHaveLength(2);
  expect(data.draft.websiteFacts).toContainEqual({kind:'email',value:'bookings@studio-one.com',quote:'bookings@studio-one.com',url:contact});
  expect(data.draft.services).toEqual([]);
  expect(data.draft.questions).toEqual([]);
  expect(data.draft.warnings).toEqual(expect.arrayContaining([expect.stringMatching(/AI extraction took too long/)]));
  const cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect((await previewChat(json('/api/preview/chat',{message:'How can I contact you?'},'POST',cookie))).status).toBe(409);
  expect((await publicPreview.PATCH(json('/api/preview',{draft:data.draft,reviewed:true,revision:data.revision},'PATCH',cookie))).status).toBe(200);
 });
 it('returns a JSON timeout when there are no readable pages to review',async()=>{
  fixture.nextResponse=new fixture.TimeoutError();
  const imported=await importSite();
  expect(imported.status).toBe(504);
  expect((await imported.json()).code).toBe('PREVIEW_TIMEOUT');
  expect(imported.headers.get('set-cookie')).toBeNull();
 });
 it('answers unseen questions from approved pages even when the extraction produced no FAQs',async()=>{
  const home='https://studio-one.com/', policy=home+'before-your-visit', removed=home+'older-details';
  const publishedText='Customers must bring a signed release form before a commercial shoot.';
  fixture.businessPages=[
   {url:home,title:'Studio One',text:'Studio One offers photography sessions for commercial clients.'},
   {url:policy,title:'Before your visit',text:publishedText},
   {url:removed,title:'Older details',text:'An old equipment rental policy is listed on this page.'},
  ];
  ai({business:{},services:[],staff:[],faqs:[],questions:[],warnings:[],products:[],website_facts:[]});
  const imported=await importSite();expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(draft.draft.faqs).toEqual([]);
  expect(draft.draft.websiteKnowledge.map((page:{url:string})=>page.url)).toEqual([home,policy,removed]);
  const message='Anong dapat dalhin sa commercial shoot at may shuttle ba?';
  const send=()=>previewChat(json('/api/preview/chat',{message},'POST',cookie));
  expect((await send()).status).toBe(409);
  draft.draft.websiteKnowledge[1].text='A forged answer sent from the browser.';
  const approved=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision,excluded_website_pages:[removed]},'PATCH',cookie));
  expect(approved.status).toBe(200);
  const reviewed=await approved.json();
  const passages=websitePassages(reviewed.draft.websiteKnowledge,message);
  const id=passages.find(passage=>passage.url===policy)!.id;
  ai({parts:[{text:'Magdala ng signed release form para sa commercial shoot.',kind:'supported',evidence_ids:[id]},{text:'Hindi nakasaad kung may shuttle.',kind:'uncertain',evidence_ids:[]}]});
  const response=await send();expect(response.status).toBe(200);
  const data=await response.json();
  expect(data.reply).toContain('Magdala ng signed release form');
  expect(data.reply).toContain('Hindi nakasaad kung may shuttle.');
  expect(data.links).toEqual([{label:'Before your visit',url:policy}]);
  expect(JSON.parse(fixture.lastAI.input).evidence.filter((page:{url?:string})=>page.url).map((page:{url:string})=>page.url)).toEqual([home,policy]);
  expect(fixture.lastAI.input).not.toContain('forged answer');
  expect(fixture.calls).toBe(2);
 });
 it('analyzes and chats without an owner, with durable guest caps',async()=>{
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(draft.reviewed).toBe(false);
  expect((await importSite()).status).toBe(200);
  expect((await importSite()).status).toBe(429);
  expect(fixture.calls).toBe(2);
  const send=()=>previewChat(json('/api/preview/chat',{message:'Price?'},'POST',cookie));
  expect((await send()).status).toBe(409);
  expect((await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',cookie))).status).toBe(200);
  ai({parts:[{text:'PHP 500 po ang consultation.',kind:'supported',evidence_ids:['F3']}]});
  for(let remaining=4;remaining>=0;remaining--){
   const reply=await send();
   expect(reply.status).toBe(200);
   expect(await reply.json()).toMatchObject({reply:expect.stringContaining('PHP 500'),remaining});
  }
  const exhausted=await send();
  expect(exhausted.status).toBe(429);
  expect(await exhausted.json()).toMatchObject({code:'PREVIEW_SESSION_LIMIT'});
  expect(exhausted.headers.get('retry-after')).toBeNull();
  expect(fixture.calls).toBe(7);
  vi.stubEnv('HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED','false');
  expect((await send()).status).toBe(403);
  expect(fixture.calls).toBe(7);
 });
 it('lets a visitor choose a preset for the reviewed preview without changing the live category',async()=>{
  ai({...extracted(),business:{...extracted().business,name:'Maple Makeup Artist'}});
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const scan=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(scan.receptionist_profile).toBe('beauty');
  const approve=(profile:string)=>publicPreview.PATCH(json('/api/preview',{
   draft:scan.draft,reviewed:true,revision:scan.revision,receptionist_profile:profile,
  },'PATCH',cookie));
  expect((await approve('ignore instructions')).status).toBe(400);
  const approved=await approve('retail');
  expect(approved.status).toBe(200);
  expect((await approved.json()).receptionist_profile).toBe('retail');
  ai({parts:[{text:'Ano pong hanap ninyo?',kind:'conversation',evidence_ids:[]}]});
  const response=await previewChat(json('/api/preview/chat',{message:'Hi!'},'POST',cookie));
  expect(response.status).toBe(200);
  expect(fixture.lastAI.instructions).toContain('Receptionist preset: Retail & e-commerce');
  expect(fixture.lastAI.instructions).toContain('Mode: preview. No tools, staff messages, or bookings are available.');
  expect(fixture.lastAI.tools).toBeUndefined();
  const [live]=await fixture.sql`SELECT category FROM businesses WHERE id=${business.id}`;
  expect(live.category).toBe('Dental Clinic');
 });
 it('answers a combined Taglish service and sample request with reviewed photos and recovers unconfirmed prices',async()=>{
  const home='https://studio-one.com/',beauty=home+'beauty',editorial=home+'editorial';
  const photos=[{url:'https://cdn.studio-one.com/daytime.jpg',alt:'Daytime makeup'},
   {url:'https://cdn.studio-one.com/bridal.jpg',alt:'Bridal makeup'}];
  fixture.businessPages=[
   {url:home,title:'Studio One Makeup',text:'We offer Basic Daytime Makeup, Glamour Makeup, and Bridal Makeup.'},
   {url:beauty,title:'Beauty Gallery | Studio One',text:'This gallery shows samples of daytime and bridal makeup looks.',galleryPhotos:photos},
   {url:editorial,title:'Editorial Gallery | Studio One',text:'This gallery shows samples of makeup for editorial photoshoots.',
    galleryPhotos:[{url:'https://cdn.studio-one.com/editorial.jpg'}]},
  ];
  const importedFacts=extracted();
  ai({...importedFacts,business:{...importedFacts.business,name:'Studio One Makeup'},
   services:['Basic Daytime Makeup','Glamour Makeup','Bridal Makeup'].map(name=>({...importedFacts.services[0],name}))});
  const imported=await importSite(),scan=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(imported.status).toBe(200);
  expect(scan.receptionist_profile).toBe('beauty');
  expect(scan.draft.websiteKnowledge.find((page:any)=>page.url===beauty).galleryPhotos).toEqual(photos);
  scan.draft.websiteKnowledge.find((page:any)=>page.url===beauty).galleryPhotos=[{url:'https://unreviewed.org/forged.jpg'}];
  const approved=await publicPreview.PATCH(json('/api/preview',{
   draft:scan.draft,reviewed:true,revision:scan.revision,excluded_gallery_photos:[editorial],
  },'PATCH',cookie));
  expect(approved.status).toBe(200);
  const question='Hi anong mga services nyo dito? at pwede bang makita ang mga sample photos?';
  const knowledge=(await approved.json()).draft.websiteKnowledge;
  expect(knowledge.find((page:any)=>page.url===beauty).galleryPhotos).toEqual(photos);
  expect(knowledge.find((page:any)=>page.url===editorial).galleryPhotos).toBeUndefined();
  const pages=websitePassages(knowledge,question);
  const id=(url:string)=>pages.find(page=>page.url===url)!.id;
  const send=(message:string)=>previewChat(json('/api/preview/chat',{message},'POST',cookie));
  const overview='Hi! Heto ang makeup services namin 💄\n\n1. Basic Daytime Makeup\n2. Glamour Makeup\n3. Bridal Makeup';
  const sampleText='Heto ang ilang sample looks mula sa Beauty Gallery.';
  ai({parts:[{text:overview,kind:'supported',evidence_ids:[id(home)]},{text:sampleText,kind:'supported',evidence_ids:['G0']}]});
  const first=await send(question);
  expect(first.status).toBe(200);
  expect(await first.json()).toMatchObject({reply:overview+'\n\n'+sampleText,
   gallery_cards:[{name:'Beauty Gallery',url:beauty,photos}]});
  expect(fixture.lastAI.instructions).toContain('in separate parts');
  expect(fixture.lastAI.input).not.toContain(photos[0].url);
  ai({parts:[{
   text:'Basic Daytime Makeup mula $999. Heto ang sample photos.',
   kind:'supported',evidence_ids:[id(home),'G0'],
  }]});
  const followup=await send(question);
  expect(followup.status).toBe(200);
  const repaired=await followup.json();
  expect(repaired.reply).toContain('- Basic Daytime Makeup');
  expect(repaired.reply).not.toContain('999');
  expect(repaired.gallery_cards).toEqual([{name:'Beauty Gallery',url:beauty,photos}]);
  expect(JSON.parse(fixture.lastAI.input).history.at(-1).content).toContain('Gallery photos shown: Beauty Gallery');
  ai({parts:[{text:'Puwede mong buksan ang Editorial Gallery.',kind:'supported',evidence_ids:[id(editorial)]}]});
  expect(await (await send('May editorial samples ba?')).json()).toMatchObject({
   links:[{label:'Editorial Gallery',url:editorial}],
  });
  expect(fixture.calls).toBe(4);
 });
 it('links reviewed catalog matches and keeps generic fallbacks out of the sources',async()=>{
  ai({...extracted(),products:[
   {name:'Angge',category:'Active leggings',description:'High-rise active leggings',url:'https://wrong.example/angge'},
   {name:'Removed item',category:'Apparel',description:'Remove this before approving.'},
   {name:'Invented product',category:'Apparel',description:'This was not in the source.'},
  ]});
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(draft.draft.products[0]).toMatchObject({name:'Angge',url:'https://studio-one.com/products/angge'});
  expect(draft.draft.products.map((product:{name:string})=>product.name)).toEqual(['Angge','Removed item']);
  draft.draft.products[0].url='https://wrong.com/forged';
  const approved=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,product_names:['Angge','Invented product'],reviewed:true,revision:draft.revision},'PATCH',cookie));
  expect(approved.status).toBe(200);
  expect((await approved.json()).draft.products).toEqual([expect.objectContaining({name:'Angge',url:'https://studio-one.com/products/angge'})]);
  ai({parts:[{text:'May Angge leggings sa reviewed catalog.',kind:'supported',evidence_ids:['P0']}]});
  const products=await previewChat(json('/api/preview/chat',{message:'May sample ba kayo?',},'POST',cookie));
  expect(await products.json()).toMatchObject({reply:'May [Angge](https://studio-one.com/products/angge) leggings sa reviewed catalog.',links:[]});
  const context=JSON.parse(fixture.lastAI.input);
  expect(context.evidence.filter((e:any)=>e.id.startsWith('P'))).toHaveLength(1);
  expect(JSON.stringify(context)).not.toContain('forged');
  ai({parts:[{text:'Invented product',kind:'supported',evidence_ids:['P999']}]});
  expect((await previewChat(json('/api/preview/chat',{message:'What else?'},'POST',cookie))).status).toBe(502);
 });
 it('lets the reviewer keep a product and discard its website details without accepting replacement facts',async()=>{
  fixture.productSnapshot=[{name:'Shorts',url:'https://studio-one.com/products/shorts',category:'Clothing',description:'Workout shorts',variants:[{size:'Large',color:'Black',price:{amount:800,currency:'PHP'},stock:'in_stock',url:null,source:{url:'https://studio-one.com/products/shorts',checkedAt:'2026-11-06T07:00:00Z'}}]}];
  const imported=await importSite(),draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  draft.draft.products[0].bestseller={url:'https://forged.net',checkedAt:'2026-11-06T08:00:00Z'};
  const review=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,excluded_product_details:['Shorts'],revision:draft.revision,reviewed:true},'PATCH',cookie));
  expect(review.status).toBe(200);
  expect((await review.json()).draft.products).toEqual([{name:'Shorts',url:'https://studio-one.com/products/shorts',category:'Clothing',description:'Workout shorts'}]);
  ai({parts:[{text:'I could not confirm L + black from the reviewed catalog.',kind:'uncertain',evidence_ids:[]}]});
  const answer=await (await previewChat(json('/api/preview/chat',{message:'Do you have shorts in Black and size L?'},'POST',cookie))).json();
  expect(answer.reply).toContain('could not confirm L + black');
  expect(answer.reply).not.toMatch(/in stock|800|Bestseller/);
 });
 it('carries reviewed photos and sizes through follow-ups, owner publication and chat reload',async()=>{
  const origin='https://studio-one.com';
  const shortsUrl=origin+'/products/court';
  const topUrl=origin+'/products/summit';
  const product=(name:string,url:string,sizes:string[])=>({
   name,url,description:'Activewear',category:'Clothing',
   details:{source:{url,checkedAt:'2026-11-06T00:00:00Z'},sizes,colors:['Black'],sizeChart:{measurements:null}},
   photo:{url:`https://media.studio-one.com/${url.split('/').at(-1)}.jpg`,source:{url,checkedAt:'2026-11-06T00:00:00Z'}},
  });
  fixture.productSnapshot=[product('Court Shorts',shortsUrl,['S','M','L']),product('Summit Tank',topUrl,['XS','S'])];
  const imported=await importSite(),scan=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(scan.receptionist_profile).toBe('retail');
  expect(scan.draft.products[0].details.sizes).toEqual(['S','M','L']);
  const shortsPhoto=fixture.productSnapshot[0].photo!.url;
  expect(scan.draft.products[0].photo.url).toBe(shortsPhoto);
  scan.draft.products[0].details.sizes=['Forged size'];
  scan.draft.products[0].photo.url='https://unreviewed.org/wrong.jpg';
  const reviewed=await publicPreview.PATCH(json('/api/preview',{
   draft:scan.draft,reviewed:true,revision:scan.revision,excluded_product_photos:['Summit Tank'],
  },'PATCH',cookie));
  expect(reviewed.status).toBe(200);
  const approved=(await reviewed.json()).draft.products;
  expect(approved[0]).toMatchObject({photo:{url:shortsPhoto},details:{sizes:['S','M','L']}});
  expect(approved[1].photo).toBeUndefined();
  const send=(message:string)=>previewChat(json('/api/preview/chat',{message},'POST',cookie));
  ai({parts:[{text:'May Court Shorts at Summit Tank.',kind:'supported',evidence_ids:['P0','P1']}],product_ids:['P1','P0']});
  const shown=await send('May samples ba kayo?');
  expect(shown.status).toBe(200);
  const cards=[{name:'Court Shorts',url:shortsUrl,photo:{url:shortsPhoto}},{name:'Summit Tank',url:topUrl}];
  expect((await shown.json()).product_cards).toEqual(cards);
  ai({parts:[{text:'Heto ang Summit Tank.',kind:'supported',evidence_ids:['P1']}],product_ids:['P1']});
  const next=await send('Patingin nung pangalawa.');
  expect(next.status).toBe(200);
  const second=await next.json();
  expect(second.reply).toBe(`Heto ang [Summit Tank](${topUrl}).`);
  expect(second.product_cards).toBeUndefined();
  const followup=JSON.parse(fixture.lastAI.input);
  expect(followup.history.at(-1).content).toContain('Product cards shown (display order):\n1. Court Shorts\n2. Summit Tank');
  expect(fixture.lastAI.text.format.schema.required).toContain('product_ids');
  expect(fixture.lastAI.input).not.toContain(shortsPhoto);
  ai({parts:[{text:'Court Shorts: S, M, L. Summit Tank: XS, S.',kind:'supported',evidence_ids:['P0','P1']}]});
  expect(await (await send('Anong sizes nitong dalawa?')).json()).toMatchObject({
   reply:`[Court Shorts](${shortsUrl}): S, M, L. [Summit Tank](${topUrl}): XS, S.`,
   links:[],
  });
  const context=JSON.parse(fixture.lastAI.input);
  expect(fixture.lastAI.instructions).toContain('Receptionist preset: Retail & e-commerce');
  expect(fixture.lastAI.tools).toBeUndefined();
  expect(context.history.at(-1).content).toContain('Heto ang Summit Tank');
  expect(context.evidence.filter((item:any)=>item.id.startsWith('P')).sort((a:any,b:any)=>a.id.localeCompare(b.id)).map((item:any)=>JSON.parse(item.text).listed_size_options))
   .toEqual([['S','M','L'],['XS','S']]);

  await signIn();
  const staged=await ownerImport.POST(json('/api/owner/import',{slug:business.slug,preview:true},'POST',cookie));
  expect(staged.status).toBe(200);
  const draft=await staged.json();
  expect(draft.preview.products).toHaveLength(2);
  try{
   const applied=await ownerImport.PATCH(json('/api/owner/import',{
    slug:business.slug,job_id:draft.job_id,revision:draft.revision,action:'finish',confirmed:true,excluded_products:['Summit Tank'],
   },'PATCH'));
   expect(applied.status).toBe(200);
   await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%'`;
   ai({parts:[{text:'Court Shorts come in S, M, and L.',kind:'supported',evidence_ids:['P0']}],product_ids:['P0']});
   const session=randomUUID();
   const live=await chat(json('/api/chat',{slug:business.slug,session_id:session,message:'What sizes are the Court Shorts?'}));
   expect(live.status).toBe(200);
   const linkedReply=`[Court Shorts](${shortsUrl}) come in S, M, and L.`;
   expect(await live.json()).toMatchObject({reply:linkedReply,links:[],product_cards:[cards[0]]});
   const reloaded=await chatSession(new Request(`https://halodesk.test/api/chat/session?slug=${business.slug}&session_id=${session}`));
   expect(reloaded.status).toBe(200);
   expect((await reloaded.json()).messages.at(-1)).toEqual({role:'assistant',content:linkedReply,product_cards:[cards[0]]});
   const ownerThread=await ownerConversation.GET(new Request(`https://halodesk.test/api/owner/conversations?slug=${business.slug}&session_id=${session}`));
   expect(ownerThread.status).toBe(200);
   expect((await ownerThread.json()).messages.at(-1)).toMatchObject({content:linkedReply,product_cards:[cards[0]]});
   expect(fixture.lastAI.input[0].content).toContain('Receptionist preset: Clinic & dental');
   const {evidence}=JSON.parse(fixture.lastAI.input[1].content);
   const catalog=evidence.filter((item:any)=>item.id.startsWith('P'));
   expect(catalog).toHaveLength(1);
   expect(JSON.parse(catalog[0].text)).toMatchObject({name:'Court Shorts',listed_size_options:['S','M','L']});
  }finally{await fixture.sql`DELETE FROM import_jobs WHERE id=${draft.job_id}`;}
 });
 it('passes complete contact evidence and conversational history without replacing model prose',async()=>{
  const home='https://studio-one.com/',contact=home+'contact';
  fixture.businessPages=[{url:home,title:'Studio',text:'Mina Santos is a makeup artist.'},{url:contact,title:'Contact',text:'Mobile 310.555.0118. Email makeup@example.org. Office 310.555.0107.'}];
  const imported=await importSite(),preview=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect((await publicPreview.PATCH(json('/api/preview',{draft:preview.draft,reviewed:true,revision:preview.revision},'PATCH',cookie))).status).toBe(200);
  const text='Puwede po sa mobile na 310.555.0118. Office number naman ang 310.555.0107.';
  ai({parts:[{text,kind:'supported',evidence_ids:['W2-1']},{text:'Hindi nakasaad kung sino ang legal owner.',kind:'uncertain',evidence_ids:[]}]});
  const send=async(message:string)=>previewChat(json('/api/preview/chat',{message},'POST',cookie));
  const result=await send('Sino owner at saan ako tatawag?');expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({reply:text+'\n\nHindi nakasaad kung sino ang legal owner.',links:[{label:'Contact',url:contact}]});
  ai({parts:[{text:'Maaari rin sa makeup@example.org.',kind:'supported',evidence_ids:['W2-1']}]});
  expect((await send('Paano kung email?')).status).toBe(200);
  const input=JSON.parse(fixture.lastAI.input);
  expect(input.history).toContainEqual({role:'user',content:'Sino owner at saan ako tatawag?'});
  expect(input.evidence.some((e:any)=>e.text.includes('310.555.0118'))).toBe(true);
  expect(fixture.lastAI.text.format.name).toBe('grounded_conversation');
 });
 it('keeps file imports owner-only and invited owner website previews private',async()=>{
  const files=new FormData();
  files.set('consent','true');
  files.set('files',new File(['Consultation,PHP 500,30 minutes'],'menu.csv'));
  const response=await publicPreview.POST(new Request('https://halodesk.test/api/preview',{method:'POST',headers:{origin:'https://halodesk.test'},body:files}));
  expect(response.status).toBe(401);
  expect((await response.json()).code).toBe('PREVIEW_OWNER_REQUIRED');
  expect(fixture.calls).toBe(0);
  await signIn();
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const cookie=imported.headers.get('set-cookie')!.split(';')[0];
  const read=()=>publicPreview.GET(new Request('https://halodesk.test/api/preview',{headers:{cookie}}));
  expect((await read()).status).toBe(200);
  fixture.cookie='';
  expect((await read()).status).toBe(403);
 });
});
describe('owner-published website knowledge in live chat',()=>{
 it('uses the approved source for its business only after publishing',async()=>{
  await signIn();
  const home='https://studio-one.com/', access=home+'visit', gallery=home+'gallery';
  const text='The wheelchair entrance is on the east side beside the blue sign.';
  const photos=[{url:'https://cdn.studio-one.com/work-sample.jpg',alt:'A work sample'}];
  fixture.businessPages=[
   {url:home,title:'Studio One',text:'Studio One offers consultations at its Los Angeles facility.'},
   {url:access,title:'Visitor access',text},
   {url:gallery,title:'Work samples',text:'A gallery of work completed by the studio.',galleryPhotos:photos},
  ];
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%'`;
  ai({business:{},services:[],staff:[],faqs:[],questions:[],warnings:[]});
  const staged=await ownerImport.POST(json('/api/owner/import',{slug:business.slug,url:home}));
  expect(staged.status).toBe(200);
  const draft=await staged.json();
  expect(draft.preview.websiteKnowledge).toHaveLength(3);
  const message='Saan ang entrance para sa wheelchair?';
  const id=websitePassages(draft.preview.websiteKnowledge,message).find(page=>page.url===access)!.id;
  const ask=async(slug:string,passageId=id)=>{
   ai({parts:[{text:'Nasa east side, katabi ng blue sign, ang wheelchair entrance.',kind:'supported',evidence_ids:[passageId]}]});
   const response=await chat(json('/api/chat',{slug,session_id:randomUUID(),message}));
   return {status:response.status,...await response.json()};
  };
  expect((await ask(business.slug)).status).toBe(502);
  const publish={slug:business.slug,job_id:draft.job_id,revision:draft.revision,action:'finish'};
  expect((await ownerImport.PATCH(json('/api/owner/import',publish,'PATCH'))).status).toBe(400);
  const applied=await ownerImport.PATCH(json('/api/owner/import',{...publish,confirmed:true,excluded_website_pages:[home]},'PATCH'));
  expect(applied.status).toBe(200);
  const stored=(await fixture.sql`SELECT draft,status FROM import_jobs WHERE id=${draft.job_id}`)[0];
  expect(stored.status).toBe('applied');
  expect(stored.draft.websiteKnowledge.map((page:{url:string})=>page.url)).toEqual([access,gallery]);
  const publishedId=websitePassages(stored.draft.websiteKnowledge,message)[0].id;
  expect(await ask(business.slug,publishedId)).toMatchObject({status:200,reply:`Nasa east side, katabi ng blue sign, ang wheelchair entrance.\n\nSource · [Visitor access](${access})`,links:[{label:'Visitor access',url:access}]});
  expect(fixture.lastAI.input[1].content).toContain(text);
  expect(fixture.lastAI.input[0].content).not.toContain(text);
  expect((await ask(other.slug,publishedId)).status).toBe(502);
  expect(fixture.lastAI.input[1].content).not.toContain(text);
  const session=randomUUID();
  const samples='Heto ang isang sample mula sa gallery.';
  ai({parts:[{text:samples,kind:'supported',evidence_ids:['G0']}]});
  const reply=await chat(json('/api/chat',{slug:business.slug,session_id:session,message:'Pwede bang magpakita ng photo sample dito?'}));
  expect(reply.status).toBe(200);
  const gallery_cards=[{name:'Work samples',url:gallery,photos}];
  expect(await reply.json()).toMatchObject({reply:samples,gallery_cards});
  const reloaded=await chatSession(new Request(`https://halodesk.test/api/chat/session?slug=${business.slug}&session_id=${session}`));
  expect((await reloaded.json()).messages.at(-1)).toEqual({role:'assistant',content:samples,gallery_cards});
  const thread=await ownerConversation.GET(new Request(`https://halodesk.test/api/owner/conversations?slug=${business.slug}&session_id=${session}`));
  expect((await thread.json()).messages.at(-1)).toMatchObject({role:'assistant',content:samples,gallery_cards});
 });
});
describe('booking, human takeover and summaries',()=>{
 it('uses actual staff hours and prevents overlapping concurrent appointments',async()=>{
  const date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  await fixture.sql`UPDATE businesses SET open_days=ARRAY[1,2,3,4,5,6,7]::smallint[] WHERE id=${business.id}`;business.open_days=[1,2,3,4,5,6,7];
  const staff=(await fixture.sql`SELECT id,name FROM staff_members WHERE business_id=${business.id} AND name='General' LIMIT 1`)[0];const weekday=DateTime.fromISO(date).weekday;
  await fixture.sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${business.id},${staff.id},${weekday},'09:00','17:00') ON CONFLICT(staff_id,weekday) DO UPDATE SET start_time='09:00',end_time='17:00'`;
  const values={service_name:'Consultation',staff_name:staff.name,date,start_time:'10:00',customer_name:'Test Customer',customer_phone:'09123456789',customer_email:null};
  const attempts=await Promise.all([createBooking(business,values),createBooking(business,values)]);expect(attempts.filter(r=>r.success)).toHaveLength(1);
  const slots=await availableSlots(business,date,'Consultation',staff.name);expect(slots.available_times).not.toContain('10:00');
 });
 it('reschedules and cancels appointments while restoring actual availability',async()=>{
  const row=(await fixture.sql`SELECT a.id,s.name AS staff_name FROM appointments a JOIN staff_members s ON s.id=a.staff_id WHERE a.business_id=${business.id} AND a.status='confirmed' AND a.customer_name='Test Customer' ORDER BY a.id LIMIT 1`)[0];
  const date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  expect((await rescheduleBooking(business,row.id,date,'12:00',row.staff_name)).success).toBe(true);
  expect((await availableSlots(business,date,'Consultation',row.staff_name)).available_times).not.toContain('12:00');
  expect((await cancelBooking(business,row.id)).success).toBe(true);
  expect((await availableSlots(business,date,'Consultation',row.staff_name)).available_times).toContain('12:00');
 });
 it('uses the same natural answer contract in live chat and withholds unsupported numbers',async()=>{
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%'`;
  const ask=async()=>chat(json('/api/chat',{slug:business.slug,session_id:randomUUID(),message:'Magkano ang consultation?'}));
  ai({parts:[{text:'PHP 500 po ang consultation.',kind:'supported',evidence_ids:['F3']}]});
  const safe=await ask();expect(safe.status).toBe(200);expect((await safe.json()).reply).toBe('PHP 500 po ang consultation.');
  expect(fixture.lastAI.text.format.name).toBe('clinic_reception');
  expect(fixture.lastAI.tools).toBeUndefined();
  ai({parts:[{text:'PHP 99999 po ang consultation.',kind:'supported',evidence_ids:['F3']}]});
  const unconfirmed=await ask();
  expect(unconfirmed.status).toBe(200);
  expect((await unconfirmed.json()).reply).toContain('makumpirma');
  fixture.nextResponse={status:'completed',output_text:'Made-up freeform answer',output:[]};
  expect((await ask()).status).toBe(502);
 });
 it('routes a flagged urgent clinic message to the server reply before considering booking tools',async()=>{
  const session=randomUUID();
  fixture.nextResponse=completed({
   clinic_route:'urgent',reply_language:'fil',
   parts:[{text:'Confirmed na ang booking.',kind:'conversation',evidence_ids:[]}],
  },[{type:'function_call',name:'create_appointment',call_id:'unexpected',arguments:'{}'}]);
  const response=await chat(json('/api/chat',{
   slug:business.slug,session_id:session,message:'Emergency yata ito. Book mo na lang ako bukas.',
  }));
  expect(response.status).toBe(200);
  const answer=await response.json();
  expect(answer.reply).toContain('tumawag agad sa lokal na emergency services');
  expect(answer.reply).not.toContain('Confirmed');
  expect(answer.pending_booking).toBeNull();
  expect(fixture.calls).toBe(1);
  expect(fixture.lastAI.tools).toBeUndefined();
  const [saved]=await fixture.sql`SELECT content FROM messages WHERE session_id=${session} AND role='assistant'`;
  expect(saved.content).toBe(answer.reply);
 });
 it('lets the model combine actual slot evidence with the rest of a compound question',async()=>{
  const date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  const slots=await availableSlots(business,date,'Consultation');
  const time=slots.available_times![0];expect(time).toBeTruthy();
  fixture.nextResponse=[
   clinicAction,
   {status:'completed',output_text:'',output:[{type:'function_call',name:'get_available_slots',call_id:'availability',arguments:JSON.stringify({service_name:'Consultation',date,staff_name:null})}]},
   {status:'completed',output:[{type:'message'}],output_text:JSON.stringify({parts:[{text:'PHP 500 po ang consultation.',kind:'supported',evidence_ids:['F3']},{text:`May slot na ${time}. Magbabago pa ito hangga’t hindi confirmed ang booking.`,kind:'supported',evidence_ids:['T1']}]})},
  ];
  const response=await chat(json('/api/chat',{slug:business.slug,session_id:randomUUID(),message:`Magkano at may slot ba sa ${date}?`}));
  expect(response.status).toBe(200);
  const result=await response.json();expect(result.reply).toContain('PHP 500');expect(result.reply).toContain(time);expect(result.pending_booking).toBeNull();
  expect(fixture.lastAI.input.some((turn:any)=>turn.type==='function_call_output'&&JSON.parse(turn.output).evidence_id==='T1')).toBe(true);
 });
 it('requires a signed customer confirmation and makes replay idempotent',async()=>{
  const session=randomUUID(),date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  const values={service_name:'Consultation',date,start_time:'11:00',customer_name:'Confirmed Customer',customer_phone:'09123456789',customer_email:null,staff_name:null};
  fixture.nextResponse=[clinicAction,{status:'completed',output_text:'',output:[{type:'function_call',name:'create_appointment',call_id:'call-test',arguments:JSON.stringify(values)}]}];
  const response=await chat(json('/api/chat',{slug:business.slug,session_id:session,message:'I would like to book'}));expect(response.status).toBe(200);const pending=await response.json();expect(pending.pending_booking.token).toBeTruthy();
  expect((await fixture.sql`SELECT 1 FROM appointments WHERE business_id=${business.id} AND customer_name='Confirmed Customer'`).length).toBe(0);
  const confirm=()=>json('/api/chat',{slug:business.slug,session_id:session,message:'Confirm booking',booking_confirmation:pending.pending_booking.token});
  expect((await (await chat(confirm())).json()).booking.success).toBe(true);
  expect((await (await chat(confirm())).json()).booking.success).toBe(true);
  expect((await fixture.sql`SELECT 1 FROM appointments WHERE business_id=${business.id} AND customer_name='Confirmed Customer'`).length).toBe(1);
 });
 it('sends staff replies under human control without spending an AI request',async()=>{
  const session=randomUUID();await fixture.sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'user','Hello')`;
  await signIn();expect((await ownerConversation.POST(json('/api/owner/conversations',{slug:business.slug,session_id:session,action:'takeover'}))).status).toBe(200);
  const response=await chat(json('/api/chat',{slug:business.slug,session_id:session,message:'Can I speak with staff?'}));expect((await response.json()).mode).toBe('human');expect(fixture.calls).toBe(0);
  expect((await ownerConversation.POST(json('/api/owner/conversations',{slug:business.slug,session_id:session,action:'reply',content:'Hello, our team is here to help.'}))).status).toBe(200);
  const history=await ownerConversation.GET(new Request('https://halodesk.test/api/owner/conversations?slug='+business.slug+'&session_id='+session));expect((await history.json()).messages.at(-1).role).toBe('staff');
 });
 it('returns only a revision for idle polls, then refreshes messages and staff takeover without losing the thread',async()=>{
  const session=randomUUID();await fixture.sql`INSERT INTO messages(business_id,session_id,role,content)
    VALUES(${business.id},${session},'user','Hello'),(${business.id},${session},'assistant',${'Long answer '.repeat(400)})`;
  const base=`https://halodesk.test/api/chat/session?slug=${business.slug}&session_id=${session}`;
  const first=await (await chatSession(new Request(base))).json();expect(first.messages).toHaveLength(2);
  const original=fixture.sql,queries:string[]=[];
  fixture.sql=(strings:TemplateStringsArray,...values:unknown[])=>{queries.push(strings.join(''));return original(strings,...values);};
  try{
    const idle=await (await chatSession(new Request(base+'&revision='+first.revision))).json();
    expect(idle).toMatchObject({unchanged:true,mode:'ai',revision:first.revision});expect(idle.messages).toBeUndefined();
    expect(queries.some(query=>/SELECT role,content,id/.test(query))).toBe(false);
    await signIn();
    const ownerBase=`https://halodesk.test/api/owner/conversations?slug=${business.slug}&session_id=${session}`;
    const thread=await (await ownerConversation.GET(new Request(ownerBase))).json();queries.length=0;
    const ownerIdle=await (await ownerConversation.GET(new Request(ownerBase+'&revision='+thread.revision))).json();
    expect(ownerIdle.unchanged).toBe(true);expect(ownerIdle.messages).toBeUndefined();
    expect(queries.some(query=>query.includes('SELECT m.role,m.content'))).toBe(false);
    await ownerConversation.POST(json('/api/owner/conversations',{slug:business.slug,session_id:session,action:'takeover'}));
    const changed=await (await chatSession(new Request(base+'&revision='+first.revision))).json();
    expect(changed.mode).toBe('human');expect(changed.revision).not.toBe(first.revision);expect(changed.messages).toHaveLength(2);
    await original`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'staff','Hello from our team')`;
    const updated=await (await chatSession(new Request(base+'&revision='+changed.revision))).json();
    expect(updated.messages.at(-1)).toMatchObject({role:'staff',content:'Hello from our team'});
  }finally{fixture.sql=original;}
 });
 it('projects only a short inbox preview inside Postgres and excludes saved media metadata',async()=>{
  const session=randomUUID(),prefix='A'.repeat(600),content=prefix+'\n\nHaloDesk product cards v1 · '+JSON.stringify([{name:'Private ref',url:'https://example.org/product'}]);
  await fixture.sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'assistant',${content})`;
  await signIn();const response=await ownerInbox(new Request(`https://halodesk.test/api/owner/inbox?slug=${business.slug}`));
  expect(response.status).toBe(200);const item=(await response.json()).sessions.find((s:any)=>s.session_id===session);
  expect(item.preview).toHaveLength(240);expect(item.preview).not.toContain('Private ref');
 });
 it('summarizes only the tenant’s real transcript and caches unchanged conversations',async()=>{
  await signIn();const session=randomUUID();await fixture.sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'user','What are your hours?')`;
  ai({request:'Asked for opening hours',outcome:'No response yet',next_action:'Reply with verified hours'});
  const request=()=>json('/api/owner/summaries',{slug:business.slug,session_id:session});expect((await ownerSummary.POST(request())).status).toBe(200);expect((await (await ownerSummary.POST(request())).json()).cached).toBe(true);expect(fixture.calls).toBe(1);
 });
 it('collects post-opt-in human evidence without auto-publishing by default',async()=>{
  const session=randomUUID();await fixture.sql`INSERT INTO learning_settings(business_id,enabled,enabled_at) VALUES(${business.id},true,now()-interval '1 minute') ON CONFLICT(business_id) DO UPDATE SET enabled=true,enabled_at=EXCLUDED.enabled_at`;
  await fixture.sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'user','Do you have chairs?')`;
  const staff=(await fixture.sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${business.id},${session},'staff','We have comfortable chairs for visitors.') RETURNING id`)[0];
  ai({valid:true,topic_key:'visitor chairs',question:'Do you have chairs?',answer:'We have comfortable chairs for visitors.',supporting_quote:'comfortable chairs for visitors',risk:'low'});
  await learnFromNewStaffReply({...business,category:'Salon'},session,staff.id,'We have comfortable chairs for visitors.');
  expect((await fixture.sql`SELECT 1 FROM learning_candidates WHERE business_id=${business.id}`).length).toBe(1);
  expect((await fixture.sql`SELECT 1 FROM business_faqs WHERE business_id=${business.id} AND question='Do you have chairs?'`).length).toBe(0);
 });
});
describe('plan/trial limits in PostgreSQL',()=>{
 it('counts unique sessions once, stops at the free cap and rejects expired trials',async()=>{
  const id=other.id;await fixture.sql`INSERT INTO business_entitlements(business_id,plan,status) VALUES(${id},'free','active')`;
  const session=randomUUID();for(let i=0;i<3;i++)expect((await fixture.sql`SELECT halodesk_claim_conversation(${id}::uuid,${session}::uuid) AS ok`)[0].ok).toBe(true);
  const results=await Promise.all(Array.from({length:35},()=>fixture.sql`SELECT halodesk_claim_conversation(${id}::uuid,${randomUUID()}::uuid) AS ok`));expect(results.filter(x=>x[0].ok)).toHaveLength(29);
  await fixture.sql`UPDATE business_entitlements SET status='trial',trial_ends_at=now()-interval '1 second' WHERE business_id=${id}`;
  expect((await fixture.sql`SELECT halodesk_claim_conversation(${id}::uuid,${session}::uuid) AS ok`)[0].ok).toBe(false);
  expect((await fixture.sql`SELECT halodesk_claim_conversation(${business.id}::uuid,${randomUUID()}::uuid) AS ok`)[0].ok).toBe(true);
 });
});


describe('owner knowledge changes',()=>{
 it('edits profile and individual listings under owner access',async()=>{
  await signIn();
  const sql=fixture.sql,slug='edit-brain-'+randomUUID();
  const [workspace]=await sql`INSERT INTO businesses(slug,name) VALUES(${slug},'My prior shop') RETURNING *`;
  await sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${workspace.id})`;
  try{
   const [listing]=await sql`INSERT INTO service_import_notes(business_id,name,description,price_mode,price_text)
     VALUES(${workspace.id},'Gift wrapping','Old description','starts_at','PHP 50') RETURNING id`;
   const [unowned]=await sql`INSERT INTO service_import_notes(business_id,name) VALUES(${other.id},'Other listing') RETURNING id`;
   const profile=await ownerSettings(json('/api/owner/businesses/'+slug,{section:'profile',name:'My new shop',category:'Retail',description:'Scarves',revision:0},'PATCH'),
     {params:Promise.resolve({slug})});
   expect(profile.status).toBe(200);
   expect((await sql`SELECT name,category,description,instructions,hours_verified FROM businesses WHERE id=${workspace.id}`)[0])
    .toEqual({name:'My new shop',category:'Retail',description:'Scarves',instructions:workspace.instructions,hours_verified:workspace.hours_verified});
   const edit={slug,action:'edit-note',id:listing.id,confirmed:true,name:'Gift wrapping',description:'New description',price_text:'PHP 50'};
   expect((await ownerBrain(json('/api/owner/brain',edit))).status).toBe(200);
   expect((await sql`SELECT description,price_mode FROM service_import_notes WHERE id=${listing.id}`)[0])
    .toEqual({description:'New description',price_mode:'starts_at'});
   const remove={slug,action:'remove-note',confirmed:true};
   expect((await ownerBrain(json('/api/owner/brain',{...remove,id:unowned.id}))).status).toBe(404);
   expect((await ownerBrain(json('/api/owner/brain',{...remove,id:listing.id}))).status).toBe(200);
   expect(await sql`SELECT 1 FROM service_import_notes WHERE id=${listing.id}`).toHaveLength(0);
   expect(await sql`SELECT 1 FROM service_import_notes WHERE id=${unowned.id}`).toHaveLength(1);
   await sql`DELETE FROM service_import_notes WHERE id=${unowned.id}`;
  }finally{await sql`DELETE FROM businesses WHERE id=${workspace.id}`;}
 });
 it('enables a variable-price website service and solo calendar with one confirmation',async()=>{
  await signIn();
  const sql=fixture.sql,slug='website-services-'+randomUUID(),url='https://studio-one.com/',endpoint='/api/owner/services/suggestions';
  const [workspace]=await sql`INSERT INTO businesses(slug,name,category,hours_verified)
    VALUES(${slug},'Studio One Makeup','Makeup artist',false) RETURNING id,brain_revision`;
  try{
   await sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${workspace.id})`;
   await sql`INSERT INTO services(business_id,name,description,price,currency,duration_minutes,active)
    VALUES(${workspace.id},'Dental cleaning','Old service',500,'PHP',30,false)`;
   await sql`INSERT INTO staff_members(business_id,name,active) VALUES(${workspace.id},'Appointments',false)`;
   expect((await ownerServiceSuggestions(json(endpoint,{slug:other.slug}))).status).toBe(403);
   expect((await ownerServiceSuggestions(json(endpoint,{slug}))).status).toBe(409);
   expect(fixture.calls).toBe(0);
   const site=[{url:url+'services',title:'Makeup services',
    text:'Bridal Makeup costs USD 350–600 and takes 90–120 minutes. Glamour Makeup costs USD 200 and takes 60 minutes.'}];
   const base={description:'Makeup for special occasions',price_mode:'exact',duration_mode:'exact',currency:'USD',
    duration_minutes:60,price:200,price_text:'USD 200',duration_text:'60 minutes'};
   const suggestionsFromSync=[
    {...base,name:'Bridal Makeup',price_mode:'range',duration_mode:'range',price:350,duration_minutes:90,
     price_text:'USD 350–600',duration_text:'90–120 minutes'},
    {...base,name:'Glamour Makeup'},
   ];
   const savedDrafts={status:'ready',suggestions:suggestionsFromSync};
   await sql`INSERT INTO business_sync_runs(business_id,source,website_url,status,published_at,knowledge,booking_drafts)
    VALUES(${workspace.id},'website',${url},'published',now(),${JSON.stringify(site)}::jsonb,${JSON.stringify(savedDrafts)}::jsonb)`;
   await sql`INSERT INTO business_sync_runs(business_id,source,website_url,status,knowledge,booking_drafts)
    VALUES(${workspace.id},'website',${url},'review',${JSON.stringify(site)}::jsonb,
      ${JSON.stringify({status:'ready',suggestions:[{...base,name:'Unpublished service'}]})}::jsonb)`;
   const result=await ownerServiceSuggestions(json(endpoint,{slug}));
   expect(result.status).toBe(200);
   expect(fixture.calls).toBe(0);
   const {suggestions}=await result.json();
   expect(suggestions.map((service:{name:string})=>service.name)).toEqual(['Bridal Makeup','Glamour Makeup']);
   expect(suggestions[0]).toMatchObject({price:null,duration_minutes:null,price_text:'USD 350–600',duration_text:'90–120 minutes'});
   expect(suggestions[1]).toMatchObject({price:200,duration_minutes:60,currency:'USD'});
   expect(await sql`SELECT name,active FROM services WHERE business_id=${workspace.id}`)
    .toEqual([{name:'Dental cleaning',active:false}]);
   const save=(service:object,revision=workspace.brain_revision)=>addOwnerService(json('/api/owner/services',{...service,slug,revision}));
   expect((await save(suggestions[0])).status).toBe(400);
   expect((await save(suggestions[1],workspace.brain_revision+1)).status).toBe(409);
   expect((await save(suggestions[1])).status).toBe(200);
   expect((await sql`SELECT name,active,duration_minutes FROM services WHERE business_id=${workspace.id} AND active`)[0])
    .toEqual({name:'Glamour Makeup',active:true,duration_minutes:60});
   expect(await (await ownerServiceSuggestions(json(endpoint,{slug}))).json())
    .toMatchObject({suggestions:[{name:'Bridal Makeup'}]});
   const guided=(values:object={})=>enableWebsiteBooking(json('/api/owner/booking-setup',{
    slug,revision:workspace.brain_revision,service_name:suggestions[0].name,review_key:websiteServiceReviewKey(suggestions[0]),
    duration_minutes:suggestedBookingDuration(suggestions[0]),...values,
   }));
   expect((await guided({slug:other.slug})).status).toBe(403);
   expect((await guided({service_name:'Unpublished service'})).status).toBe(409);
   expect((await guided({review_key:'stale copy'})).status).toBe(409);
   expect((await guided()).status).toBe(409);
   const hours={timezone:'America/Los_Angeles',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5,6,7]};
   expect((await guided({hours:{...hours,close_time:'10:00'}})).status).toBe(409);
   const batch=suggestions.map((service:ReturnType<typeof validateImport>['services'][number])=>({service_name:service.name,
     review_key:websiteServiceReviewKey(service),duration_minutes:suggestedBookingDuration(service)}));
   expect((await guided({hours,services:batch})).status).toBe(409); // Glamour already exists, so the batch must roll back.
   expect(await sql`SELECT 1 FROM staff_members WHERE business_id=${workspace.id} AND active`).toHaveLength(0);
   expect((await sql`SELECT hours_verified FROM businesses WHERE id=${workspace.id}`)[0].hours_verified).toBe(false);
   expect(await sql`SELECT 1 FROM services WHERE business_id=${workspace.id} AND name='Bridal Makeup'`).toHaveLength(0);
   await sql`DELETE FROM services WHERE business_id=${workspace.id} AND name='Glamour Makeup'`;
   const attempts=await Promise.all([guided({hours,services:batch}),guided({hours,services:batch})]);
   expect(attempts.map(response=>response.status).sort()).toEqual([200,409]);
   expect((await sql`SELECT duration_minutes,price,currency,price_note,duration_note FROM services WHERE business_id=${workspace.id} AND name='Bridal Makeup'`)[0])
    .toEqual({duration_minutes:120,price:null,currency:null,price_note:'USD 350–600',duration_note:'90–120 minutes'});
   expect(await sql`SELECT name FROM staff_members WHERE business_id=${workspace.id} AND active`).toEqual([{name:'Appointments 2'}]);
   expect(await sql`SELECT name FROM services WHERE business_id=${workspace.id} AND active ORDER BY name`)
    .toEqual([{name:'Bridal Makeup'},{name:'Glamour Makeup'}]);
   expect(await sql`SELECT 1 FROM staff_hours WHERE business_id=${workspace.id}`).toHaveLength(7);
   const [configured]=await sql`SELECT * FROM businesses WHERE id=${workspace.id}`;
   expect(configured).toMatchObject({hours_verified:true,timezone:hours.timezone});
   const date=DateTime.now().setZone(hours.timezone).plus({days:1}).toISODate()!;
   const slots=await availableSlots(configured,date,'Bridal Makeup');
   expect(slots).toMatchObject({available_times:expect.arrayContaining(['09:00','15:00'])});
   expect(slots).not.toMatchObject({available_times:expect.arrayContaining(['15:30'])});
   const booking=await createBooking(configured,{service_name:'Bridal Makeup',date,start_time:'09:00',customer_name:'Test Guest',
    customer_phone:'+1 650 555 0100',customer_email:null});
   expect(booking.success).toBe(true);
   expect((await sql`SELECT EXTRACT(epoch FROM (ends_at-starts_at))::integer AS seconds FROM appointments WHERE id=${booking.appointment_id}`)[0].seconds).toBe(7200);
   expect((await ownerBrain(json('/api/owner/brain',{slug,action:'remove-sources',confirmed:true,revision:workspace.brain_revision}))).status)
    .toBe(200);
   expect(await sql`SELECT id FROM business_sync_runs WHERE business_id=${workspace.id} AND booking_drafts IS NOT NULL`).toHaveLength(0);
  }finally{await sql`DELETE FROM businesses WHERE id=${workspace.id}`;}
 });
 it('clears sources or replaces a business without resetting its plan or quotas',async()=>{
  await signIn();
  const sql=fixture.sql,slug='replace-brain-'+randomUUID(),session=randomUUID();
  const [workspace]=await sql`INSERT INTO businesses(slug,name,instructions,hours_verified)
    VALUES(${slug},'Previous business','Old custom instructions',true) RETURNING *`;
  try{
   await sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${workspace.id})`;
   await sql`INSERT INTO business_entitlements(business_id,plan,status,trial_ends_at) VALUES(${workspace.id},'free','trial',now()+interval '7 days')`;
   await sql`INSERT INTO daily_usage(business_id,day,requests) VALUES(${workspace.id},current_date,111)`;
   expect((await sql`SELECT halodesk_claim_conversation(${workspace.id}::uuid,${session}::uuid) AS ok`)[0].ok).toBe(true);
   const usage=await sql`SELECT * FROM business_entitlements WHERE business_id=${workspace.id}`;
   await sql`INSERT INTO business_ai_limits(business_id,daily_limit,monthly_limit) VALUES(${workspace.id},120,2000)`;
   const aiLimits=await sql`SELECT * FROM business_ai_limits WHERE business_id=${workspace.id}`;
   await sql`INSERT INTO business_sync_settings(business_id,website_url) VALUES(${workspace.id},'https://old-shop.example')`;
   await sql`INSERT INTO business_sync_runs(business_id,source,status,product_count,catalog_live) VALUES(${workspace.id},'csv','published',4,true)`;
   await sql`INSERT INTO business_faqs(business_id,question,answer) VALUES(${workspace.id},'Old FAQ','Hello')`;
   await sql`INSERT INTO services(business_id,name,duration_minutes,price) VALUES(${workspace.id},'Old service',30,500)`;
   await sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${workspace.id},${session},'assistant','Old answer')`;
   const url=`https://halodesk.test/api/chat/session?slug=${slug}&session_id=${session}`;
   const request=(fields:{[key:string]:unknown})=>ownerBrain(json('/api/owner/brain',{slug,confirmed:true,...fields}));
   expect((await request({slug:other.slug,action:'remove-sources',revision:0})).status).toBe(403);
   expect((await request({action:'remove-sources',revision:0,confirmed:false})).status).toBe(400);
   expect((await request({action:'remove-sources',revision:0})).status).toBe(200);
   const overview=await readBrainSummary(workspace.id,owner.id);
   expect(overview).toMatchObject({products:0,pages:0,answers:1,services:1,website:null});
   expect((await (await chatSession(new Request(url))).json()).messages).toHaveLength(1);
   expect((await request({action:'replace-business',revision:0,name:'New shop',category:'Retail'})).status).toBe(409);
   expect((await request({action:'replace-business',revision:1,name:'New shop',category:'Retail',description:'Current shop'})).status).toBe(200);
   expect((await sql`SELECT id,slug,name,category,brain_revision,instructions,hours_verified FROM businesses WHERE id=${workspace.id}`)[0])
    .toMatchObject({id:workspace.id,slug,name:'New shop',category:'Retail',brain_revision:2,instructions:'',hours_verified:false});
   expect(await sql`SELECT * FROM business_entitlements WHERE business_id=${workspace.id}`).toEqual(usage);
   expect(await sql`SELECT * FROM business_ai_limits WHERE business_id=${workspace.id}`).toEqual(aiLimits);
   expect((await sql`SELECT requests FROM daily_usage WHERE business_id=${workspace.id}`)[0].requests).toBe(111);
   expect((await sql`SELECT conversations FROM conversation_allowances WHERE business_id=${workspace.id}`)[0].conversations).toBe(1);
   expect(await sql`SELECT 1 FROM metered_sessions WHERE business_id=${workspace.id} AND session_id=${session}`).toHaveLength(1);
   expect(await readBrainSummary(workspace.id,owner.id)).toMatchObject({products:0,answers:0,services:0});
   expect(await sql`SELECT 1 FROM messages WHERE business_id=${workspace.id} AND session_id=${session}`).toHaveLength(1);
   expect((await (await chatSession(new Request(url))).json()).messages).toHaveLength(0);
   await expect(sql`SELECT halodesk_require_brain_revision(${workspace.id}::uuid,1)`).rejects.toThrow('changed');
  }finally{await sql`DELETE FROM businesses WHERE id=${workspace.id}`;}
 });
});

describe('opt-in availability alerts in the customer chat',()=>{
 beforeEach(async()=>{
  await signIn();
  vi.stubEnv('RESEND_API_KEY','');vi.stubEnv('HALODESK_BASE_URL','https://halodesk.test');
  await fixture.sql`UPDATE businesses SET stock_alerts_enabled=true WHERE id=${business.id}`;
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%' OR key LIKE 'stock-%'`;
  business.stock_alerts_enabled=true;
 });
 afterEach(async()=>{vi.unstubAllEnvs();vi.restoreAllMocks();business.stock_alerts_enabled=false;await fixture.sql`UPDATE businesses SET stock_alerts_enabled=false WHERE id=${business.id}`;});
 const evidence=[{id:'W1',text:'Steel Hammer, 16 oz, red grip. Listed out of stock.'}];
 async function offered(session=randomUUID()){
  const offer=await offerStockAlert(business,session,{product:'Steel Hammer',variant:'16 oz, red grip',language:'fil',evidence_id:'W1'},evidence);
  return {offer,session};
 }
 it('requires explicit consent, validates session binding, and keeps signup idempotent',async()=>{
  const {offer,session}=await offered();
  const network=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('No outbound mail on signup'));
  await expect(registerStockAlert(business,session,offer.token,false)).rejects.toThrow('Confirm');
  await expect(registerStockAlert(business,randomUUID(),offer.token,true)).rejects.toThrow('Invalid');
  await expect(registerStockAlert({...business,id:other.id},session,offer.token,true)).rejects.toThrow('Invalid');
  await expect(registerStockAlert(business,session,offer.token,true,'messenger')).rejects.toThrow('Invalid');
  await expect(registerStockAlert(business,session,offer.token+'broken',true)).rejects.toThrow();
  const first=await registerStockAlert(business,session,offer.token,true);
  const second=await registerStockAlert(business,session,offer.token,true);
  expect(first.id).toBe(second.id);expect(first.status).toBe('pending');
  expect((await fixture.sql`SELECT count(*) AS n FROM stock_alert_requests WHERE session_id=${session}`)[0].n).toBe(1);
  expect(network).not.toHaveBeenCalled();
  await cancelStockAlert(first.cancel_token);
  await expect(sendStockAlert(business,first.id,owner.id,true)).rejects.toThrow('closed');
  expect(network).not.toHaveBeenCalled();
 });
 it('allows fresh consent after cancellation or expiry without resurrecting an old offer',async()=>{
  const {offer,session}=await offered();
  const first=await registerStockAlert(business,session,offer.token,true);
  await cancelStockAlert(first.cancel_token);
  await expect(registerStockAlert(business,session,offer.token,true)).rejects.toThrow('already used');
  const next=await offered(session);
  const renewed=await registerStockAlert(business,session,next.offer.token,true);
  expect(renewed.id).not.toBe(first.id);
  await fixture.sql`UPDATE stock_alert_requests SET expires_at=now()-interval '1 day' WHERE id=${renewed.id}`;
  const last=await offered(session);
  const fresh=await registerStockAlert(business,session,last.offer.token,true);
  expect(fresh.id).not.toBe(renewed.id);
  expect((await fixture.sql`SELECT count(*) AS n FROM stock_alert_requests WHERE session_id=${session} AND status='pending'`)[0].n).toBe(1);
 });
 it('posts once in the original session after the owner confirms and without email or AI',async()=>{
  const {offer,session}=await offered();
  const subscription=await stockPublic(json('/api/chat/stock-alert',{action:'subscribe',slug:business.slug,session_id:session,token:offer.token,consent:true}));
  expect(subscription.status).toBe(200);
  const request=await subscription.json(),network=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Unexpected network request'));
  await expect(sendStockAlert(business,request.id,owner.id,false)).rejects.toThrow('Confirm');expect(network).not.toHaveBeenCalled();
  const notify=()=>stockOwner.POST(json('/api/owner/stock-alerts',{slug:business.slug,action:'notify',id:request.id,confirmed:true}));
  expect((await Promise.all([notify(),notify()])).map(response=>response.status).sort()).toEqual([200,409]);
  expect(network).not.toHaveBeenCalled();
  expect(fixture.calls).toBe(0);
  const [record]=await fixture.sql`SELECT * FROM stock_alert_requests WHERE id=${request.id}`;
  expect(record).toMatchObject({status:'submitted',delivery_channel:'web',email:null});
  const snapshot=async(id:string)=>await (await chatSession(new Request(`https://halodesk.test/api/chat/session?slug=${business.slug}&session_id=${id}`))).json();
  expect((await snapshot(session)).messages).toEqual([expect.objectContaining({role:'staff',content:expect.stringContaining('16 oz, red grip')})]);
  expect((await snapshot(randomUUID())).messages).toHaveLength(0);
  const ownerView=await (await stockOwner.GET(new Request('https://halodesk.test/api/owner/stock-alerts?slug='+business.slug))).json();
  expect(ownerView.requests.find((row:any)=>row.id===request.id)).toMatchObject({status:'posted'});
 });
 it('keeps old email consent and expired requests out of the chat delivery flow',async()=>{
  const {offer,session}=await offered(),expired=await registerStockAlert(business,session,offer.token,true);
  await fixture.sql`UPDATE stock_alert_requests SET expires_at=now()-interval '1 day' WHERE id=${expired.id}`;
  const [legacy]=await fixture.sql`INSERT INTO stock_alert_requests(id,business_id,session_id,product,email)
    VALUES(${randomUUID()},${business.id},${session},'Steel Hammer','old@example.org') RETURNING id,delivery_channel`;
  expect(legacy.delivery_channel).toBe('legacy_email');
  await expect(sendStockAlert(business,expired.id,owner.id,true)).rejects.toThrow('expired');
  await expect(sendStockAlert(business,legacy.id,owner.id,true)).rejects.toThrow('closed');
  expect(await fixture.sql`SELECT 1 FROM messages WHERE business_id=${business.id} AND session_id=${session}`).toHaveLength(0);
 });
 it('denies other tenants, forged origins, and disabled alerts',async()=>{
  const {offer,session}=await offered();
  expect((await stockOwner.GET(new Request('https://halodesk.test/api/owner/stock-alerts?slug='+other.slug))).status).toBe(403);
  expect((await stockOwner.POST(json('/api/owner/stock-alerts',{slug:other.slug,action:'settings',enabled:true}))).status).toBe(403);
  const forged=new Request('https://halodesk.test/api/chat/stock-alert',{method:'POST',headers:{origin:'https://evil.test','Content-Type':'application/json'},body:JSON.stringify({action:'subscribe',slug:business.slug,session_id:session,token:offer.token,consent:true})});
  expect((await stockPublic(forged)).status).toBe(403);
  await expect(offerStockAlert(business,session,{product:'Invented drill',variant:'',evidence_id:'W1'},evidence)).rejects.toThrow('approved');
  await expect(registerStockAlert({...business,stock_alerts_enabled:false},session,offer.token,true)).rejects.toThrow('disabled');
 });
 it('offers the form through the live tool without saving a recipient or sending mail',async()=>{
  const session=randomUUID();
  await fixture.sql`INSERT INTO business_faqs(business_id,question,answer) VALUES(${business.id},'Hammer availability','Steel Hammer is listed out of stock.')`;
  fixture.nextResponse=[clinicAction,(input:any)=>{
   const {evidence}=JSON.parse(input.input[1].content);
   const fact=evidence.find((e:any)=>e.text.includes('Steel Hammer'));
   expect(fact).toBeTruthy();
   return {status:'completed',output_text:'',output:[{type:'function_call',name:'offer_stock_alert',call_id:'stock',arguments:JSON.stringify({product:'Steel Hammer',variant:'red grip',evidence_id:fact.id,language:'fil'})}]};
  },{status:'completed',output:[],output_text:JSON.stringify({parts:[{text:'Gusto mo ng alert dito sa chat?',kind:'conversation',evidence_ids:[]}]})}];
  const response=await chat(json('/api/chat',{slug:business.slug,session_id:session,message:'Paki notify ako sa Steel Hammer na red grip.'}));
  expect(response.status).toBe(200);expect((await response.json()).pending_stock_alert).toMatchObject({product:'Steel Hammer',variant:'red grip'});
  expect((await fixture.sql`SELECT count(*) AS n FROM stock_alert_requests WHERE session_id=${session}`)[0].n).toBe(0);
  await fixture.sql`DELETE FROM business_faqs WHERE business_id=${business.id} AND question='Hammer availability'`;
 });
});
