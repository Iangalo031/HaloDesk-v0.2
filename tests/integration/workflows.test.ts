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
  return fixture.nextResponse;
 }};
}}));
vi.mock('@/lib/website-extract',()=>({extractWebsite:async(url:string)=>({text:fixture.businessPages.length?fixture.businessPages.map(page=>`PAGE: ${page.url}\n${page.text}`).join('\n'):'Studio One offers a consultation for PHP 500. A consultation takes 30 minutes. Our opening hours are Monday to Friday from 09:00 to 17:00. Catalog: Angge and Removed item.',source:url,pages:fixture.businessPages.length?fixture.businessPages.map(page=>page.url):[url],businessPages:fixture.businessPages,truncated:false,productLinks:[{label:'Angge',url:'https://studio-one.com/products/angge'}],products:fixture.productSnapshot})}));
import {makeToken} from '@/lib/auth';
import * as adminOwners from '@/app/api/admin/owners/route';
import * as adminBusiness from '@/app/api/admin/businesses/route';
import * as publicPreview from '@/app/api/preview/route';
import {POST as previewChat} from '@/app/api/preview/chat/route';
import * as ownerImport from '@/app/api/owner/import/route';
import * as ownerConversation from '@/app/api/owner/conversations/route';
import * as ownerFaqs from '@/app/api/owner/faqs/route';
import * as ownerStaff from '@/app/api/owner/staff/route';
import * as ownerSummary from '@/app/api/owner/summaries/route';
import {POST as chat} from '@/app/api/chat/route';
import {makeOwnerToken} from '@/lib/owner-auth';
import {createBooking,availableSlots,rescheduleBooking,cancelBooking} from '@/lib/booking';
import {learnFromNewStaffReply} from '@/lib/learning';
import {validateImport} from '@/lib/import-draft';
import {websitePassages} from '@/lib/website-knowledge';
import OwnerBusinessPage from '@/app/owner/[slug]/page';
let pg:PGlite,business:any,other:any,owner:any,previewCookie='';
function op(strings:TemplateStringsArray,...values:any[]){const text=strings.reduce((a,s,i)=>a+s+(i<values.length?'$'+(i+1):''),'');return {text,values,catch(reject:any){return pg.query(text,values).then(r=>r.rows).catch(reject);},then(resolve:any,reject:any){return pg.query(text,values).then(r=>r.rows).then(resolve,reject);}};}
const extracted=()=>validateImport({business:{name:'Studio One',description:'Consultation studio',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5]},services:[{name:'Consultation',description:'General consultation',duration_minutes:30,price:500,currency:'PHP',price_mode:'exact',duration_mode:'exact'}],faqs:[],staff:[],questions:[],warnings:[]});
function json(path:string,data:any,method='POST',cookie=''){return new Request('https://halodesk.test'+path,{method,headers:{origin:'https://halodesk.test','Content-Type':'application/json',cookie},body:JSON.stringify(data)});}
function ai(data:any){fixture.nextResponse={status:'completed',output_text:JSON.stringify(data),output:[]};}
async function signIn(){fixture.cookie=await makeOwnerToken(owner);}
beforeAll(async()=>{
 process.env.ADMIN_SESSION_SECRET='test-session-secret-for-ephemeral-db-only-123456789';process.env.OPENAI_API_KEY='test-not-a-real-key';process.env.DATABASE_URL='test-only';process.env.HALODESK_PUBLIC_PREVIEW_ENABLED='true';
 delete process.env.RESEND_API_KEY;delete process.env.HALODESK_LEARNING_AUTO_APPROVE;
 pg=new PGlite({extensions:{btree_gist,pgcrypto}});
 for(const file of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql'])await pg.exec(readFileSync('db/'+file,'utf8'));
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
  ai({fact_ids:[3],needs_staff:false,intent:'facts'});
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
  ai({fact_ids:[3],needs_staff:false,intent:'facts'});
  for(let i=0;i<10;i++){
   expect((await previewChat(json('/api/preview/chat',{message:'Price?'},'POST',cookie))).status).toBe(200);
  }
  expect((await previewChat(json('/api/preview/chat',{message:'Price?'},'POST',cookie))).status).toBe(429);
  expect(fixture.calls).toBe(11);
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
  ai({intent:'facts',language:'fil',needs_staff:true,fact_ids:[],website_answers:[
   {topic:'commercial shoot',status:'answered',evidence:[{passage_id:id,quote:publishedText}]},
   {topic:'shuttle',status:'missing',evidence:[]},
  ]});
  const response=await send();expect(response.status).toBe(200);
  const data=await response.json();
  expect(data.reply).toContain(publishedText);
  expect(data.reply).toContain('Wala pong kumpirmadong detalye tungkol sa “shuttle”');
  expect(data.links).toEqual([{label:'Before your visit',url:policy}]);
  expect(JSON.parse(fixture.lastAI.input).website_sources.map((page:{url:string})=>page.url)).toEqual([home,policy]);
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
  ai({fact_ids:[3],needs_staff:false,intent:'facts'});
  for(let remaining=4;remaining>=0;remaining--){
   const reply=await send();
   expect(reply.status).toBe(200);
   expect(await reply.json()).toMatchObject({reply:expect.stringContaining('PHP 500'),remaining});
  }
  expect((await send()).status).toBe(429);
  expect(fixture.calls).toBe(7);
  vi.stubEnv('HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED','false');
  expect((await send()).status).toBe(403);
  expect(fixture.calls).toBe(7);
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
  ai({fact_ids:[],product_ids:[0,1,999],language:'fil',intent:'facts',needs_staff:false,localized_text:'https://wrong.com'});
  const products=await previewChat(json('/api/preview/chat',{message:'May mga sample ba kayo ng leggings?'},'POST',cookie));
  expect(await products.json()).toMatchObject({reply:expect.stringContaining('Heto ang ilang halimbawa'),links:[{label:'Angge',url:'https://studio-one.com/products/angge'}]});
  ai({fact_ids:[999],product_ids:[],language:'fil',intent:'facts',needs_staff:true,localized_text:'Available lahat. Visit https://wrong.com.'});
  const unknown=await previewChat(json('/api/preview/chat',{message:'May stock pa ba sa size XL?'},'POST',cookie));
  expect(await unknown.json()).toMatchObject({reply:expect.stringContaining('Wala pa po akong kumpirmadong detalye'),links:[]});
  ai({intent:'off_topic',language:'fil'});
  const offTopic=await previewChat(json('/api/preview/chat',{message:'Nagbebenta ba kayo ng bike dito?'},'POST',cookie));
  expect(await offTopic.json()).toMatchObject({reply:expect.stringContaining('tungkol sa Studio One'),links:[]});
 });
 it('answers the Jo Collection-style five-turn conversation from reviewed variant evidence',async()=>{
  const item=(name:string,slug:string,amount:number,color:string,stock:'in_stock'|'out_of_stock')=>{
   const url='https://studio-one.com/products/'+slug,source={url,checkedAt:'2026-11-06T07:00:00.000Z'};
   return {name,url,category:'Shorts',description:'Workout shorts',variants:[{size:'Large',color,price:{amount,currency:'PHP'},stock,url:url+'?variant=large',source}]};
  };
  const edge=item('Studio Shorts','studio-shorts',450,'Navy','in_stock');
  const more=item('Sprint Shorts','sprint-shorts',875,'Black','out_of_stock');
  const less=item('Trail Shorts','trail-shorts',720,'Black','in_stock');
  fixture.productSnapshot=[edge,more,less,{name:'Edzz',url:'https://studio-one.com/products/edzz',description:'Training set',category:'Sets',bestseller:{url:'https://studio-one.com/',checkedAt:'2026-11-06T07:00:00.000Z'}}];
  const imported=await importSite();expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(draft.draft.products).toHaveLength(4);
  draft.draft.products[2].variants[0].price.amount=1;
  const approved=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',cookie));
  expect(approved.status).toBe(200);
  const reviewed=await approved.json();
  expect(reviewed.draft.products[2].variants[0].price.amount).toBe(720);
  expect(reviewed.suggested_questions).toEqual(['What products do you have?','Do you have Studio Shorts in Large and Navy?','Which products have a Bestseller badge?']);

  const ask=async(message:string,shopping:unknown,product_ids:number[]=[])=>{
   ai({fact_ids:[],product_ids,needs_staff:false,intent:'facts',language:'fil',localized_text:'Guaranteed live stock for all sizes for PHP 1.',referral_text:'',shopping});
   const response=await previewChat(json('/api/preview/chat',{message},'POST',cookie));
   expect(response.status).toBe(200);
   return response.json();
  };
  const popular=await ask('Ano ang pinaka mabenta nyong products?',null);
  expect(popular.reply).toContain('Bestseller badge');
  expect(popular.reply).toContain('sales ranking');
  expect(popular.reply).toContain('Edzz');
  expect(popular.reply).not.toContain('Guaranteed');
  const unknown=await ask('May mga belts ba kayo dito?',{action:'find',mode:'new',query:'belts',size:null,color:null});
  expect(unknown.reply).toMatch(/wal[aá].*nakitang tugma/i);
  expect(unknown.links).toEqual([{label:'Bisitahin ang website',url:'https://studio-one.com/'}]);
  const shorts=await ask('May shorts ba kayong large?',{action:'availability',mode:'new',query:'shorts',size:'Large',color:null},[1,2]);
  expect(shorts.reply).toContain('Studio Shorts · Large / Navy');
  const black=await ask('black sana',{action:'find',mode:'new',query:null,size:null,color:'black'},[0]);
  expect(black.reply).toContain('Trail Shorts · Large / Black · nakalistang may stock');
  expect(black.reply).toContain('Sprint Shorts · Large / Black · nakalistang out of stock');
  expect(black.reply).not.toContain('Navy');
  const prices=await ask('Alin ang mas mura?',null);
  expect(JSON.parse(fixture.lastAI.input).shopping_context).toMatchObject({query:'shorts',size:'large',color:'black'});
  expect(prices.reply.indexOf('Trail Shorts')).toBeLessThan(prices.reply.indexOf('Sprint Shorts'));
  expect(prices.reply).toContain('₱720.00');
  expect(prices.reply).not.toMatch(/Navy|₱450|PHP 1\b|Guaranteed/);
  expect(prices.links.map((link:{url:string})=>link.url)).toEqual(['https://studio-one.com/products/trail-shorts?variant=large','https://studio-one.com/products/sprint-shorts?variant=large']);
  expect(prices.remaining).toBe(0);
  expect(fixture.calls).toBe(6);
 });
 it('lets the reviewer keep a product and discard its website details without accepting replacement facts',async()=>{
  fixture.productSnapshot=[{name:'Shorts',url:'https://studio-one.com/products/shorts',category:'Clothing',description:'Workout shorts',variants:[{size:'Large',color:'Black',price:{amount:800,currency:'PHP'},stock:'in_stock',url:null,source:{url:'https://studio-one.com/products/shorts',checkedAt:'2026-11-06T07:00:00Z'}}]}];
  const imported=await importSite(),draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  draft.draft.products[0].bestseller={url:'https://forged.net',checkedAt:'2026-11-06T08:00:00Z'};
  const review=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,excluded_product_details:['Shorts'],revision:draft.revision,reviewed:true},'PATCH',cookie));
  expect(review.status).toBe(200);
  expect((await review.json()).draft.products).toEqual([{name:'Shorts',url:'https://studio-one.com/products/shorts',category:'Clothing',description:'Workout shorts'}]);
  ai({intent:'facts',language:'en',shopping:{action:'availability',mode:'new',query:'shorts',size:'L',color:'black'}});
  const answer=await (await previewChat(json('/api/preview/chat',{message:'Do you have shorts in Black and size L?'},'POST',cookie))).json();
  expect(answer.reply).toContain('could not confirm L + black');
  expect(answer.reply).not.toMatch(/in stock|800|Bestseller/);
 });
 it('answers both parts of owner/contact and team/home-service questions from the reviewed source',async()=>{
  const home='https://studio-one.com/', contact=home+'contact', services=home+'services-2-1';
  const contactText='Mina Santos Los Angeles, CA M 310.555.0118 Email: makeup@example.org';
  const travel='Travel fee (starting at $35 within 8 miles of Los Angeles)';
  fixture.businessPages=[
   {url:home,title:'Home | Studio One',text:'Mina Santos Professional makeup artist and hair stylist. makeup@example.org 310.555.0107'},
   {url:contact,title:'Contact | Studio One',text:contactText},
   {url:services,title:'Services | Studio One',text:`Bridal makeup. ${travel}`},
  ];
  ai({...extracted(),products:[],website_facts:[
   {kind:'contact_name',value:'Mina Santos',quote:contactText,source_url:contact},
   {kind:'owner',value:'Mina Santos',quote:contactText,source_url:contact},
   {kind:'manager',value:'Unlisted Manager',quote:'Manager: Unlisted Manager',source_url:contact},
  ]});
  const imported=await importSite();expect(imported.status).toBe(200);
  const draft=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(draft.draft.websiteFacts.map((fact:{kind:string})=>fact.kind)).toEqual(expect.arrayContaining(['email','phone','contact_name','on_location']));
  expect(draft.draft.websiteFacts.some((fact:{kind:string})=>fact.kind==='owner'||fact.kind==='manager')).toBe(false);
  draft.draft.websiteFacts.push({kind:'owner',value:'Forged Owner',quote:'Forged Owner',url:contact});
  const approved=await publicPreview.PATCH(json('/api/preview',{draft:draft.draft,reviewed:true,revision:draft.revision},'PATCH',cookie));
  expect(approved.status).toBe(200);
  const reviewed=await approved.json();
  expect(reviewed.draft.websiteFacts.some((fact:{kind:string})=>fact.kind==='owner')).toBe(false);
  expect(reviewed.suggested_questions).toContain('How can I contact you?');

  ai({intent:'facts',language:'en',fact_ids:[],needs_staff:true,website_topics:['owner'],localized_text:'Mina is the owner.'});
  const send=async(message:string)=>(await previewChat(json('/api/preview/chat',{message},'POST',cookie))).json();
  const ownerAndContact=await send('sino pinaka may ari nito at pano ko kayo makocontact?');
  expect(ownerAndContact.reply).toContain('Mina Santos bilang makeup at hair artist');
  expect(ownerAndContact.reply).toContain('kung sino ang may-ari');
  expect(ownerAndContact.reply).toContain('mag-email sa makeup@example.org');
  expect(ownerAndContact.reply).toContain('tumawag sa 310.555.0118, ang nakalistang mobile number');
  expect(ownerAndContact.reply).toContain('Nakalista rin ang 310.555.0107.');
  expect(ownerAndContact.reply).not.toMatch(/Mina is the owner|Forged Owner/);
  expect(ownerAndContact.links).toEqual([{label:'Professional profile',url:home},{label:'Contact page',url:contact}]);

  ai({intent:'facts',language:'fil',fact_ids:[],needs_staff:true,website_topics:[]});
  const teamAndHome=await send('ilan kayong makeupartist and nakakapag home service ba kayo?');
  expect(teamAndHome.reply).toContain('Wala pong nakalistang kabuuang bilang ng makeup artists');
  expect(teamAndHome.reply).toContain(travel);
  expect(teamAndHome.reply).toContain('location at date');
  expect(teamAndHome.links).toEqual([{label:'Professional profile',url:home},{label:'Service details',url:services},{label:'Contact page',url:contact}]);

  ai({intent:'facts',language:'en',fact_ids:[],needs_staff:true});
  const english=await send('Who is your manager or owner of this business?');
  expect(english.reply).toContain('Mina Santos as a makeup and hair artist');
  expect(english.reply).toContain('does not say who the owner or manager is');
 });
 it('gives usable next steps and independent answers across the four website-preview questions',async()=>{
  const home='https://studio-one.com/', contact=home+'contact', bio=home+'bio';
  const introduction='Mina Santos Professional makeup artist and hair stylist.';
  const career='Before establishing my base in Los Angeles over the past decade, I worked as a freelance makeup artist in several cities.';
  const header=introduction+' makeup@example.org 310.555.0107';
  const contactText='Contact Mina Santos. Los Angeles, CA M 310.555.0118 Email: makeup@example.org';
  fixture.businessPages=[
   {url:home,title:'Home | Studio One',text:header},
   {url:contact,title:'Contact | Studio One',text:header+' '+contactText},
   {url:bio,title:'Bio | Studio One',text:header+' '+career,knowledgeText:introduction+'\n'+career},
  ];
  ai({...extracted(),products:[],website_facts:[
   {kind:'contact_name',value:'Mina Santos',quote:contactText,source_url:contact},
  ]});
  const imported=await importSite();
  expect(imported.status).toBe(200);
  const preview=await imported.json(),cookie=imported.headers.get('set-cookie')!.split(';')[0];
  expect(preview.draft.websiteFacts).toContainEqual({kind:'professional_history',value:career,quote:career,url:bio});
  expect(preview.draft.websiteFacts.some((fact:{kind:string})=>fact.kind==='business_history')).toBe(false);
  const approved=await publicPreview.PATCH(json('/api/preview',{draft:preview.draft,reviewed:true,revision:preview.revision},'PATCH',cookie));
  expect(approved.status).toBe(200);
  async function ask(message:string,choice:Record<string,unknown>){
   ai({intent:'facts',language:'fil',fact_ids:[],needs_staff:true,website_topics:[],...choice});
   const response=await previewChat(json('/api/preview/chat',{message},'POST',cookie));
   expect(response.status).toBe(200);
   return response.json();
  }
  const schedule=await ask('Hi anong available schedules nyo for this month?',{intent:'booking'});
  expect(schedule.reply).toMatch(/serbisyo at mga petsa o oras[\s\S]*live na calendar[\s\S]*310\.555\.0118/);
  expect(schedule.reply).not.toContain('310.555.0107');
  expect(schedule.links).toEqual([{label:'Contact page',url:contact}]);
  const team=await ask('ilang makeupartist ang meron kayo at may business permit ba kayo?',{
   website_answers:[{topic:'business permit',status:'missing',evidence:[]}],
  });
  expect(team.reply).toContain('Mina Santos bilang makeup at hair artist');
  expect(team.reply).toContain('Wala pong nakalistang kabuuang bilang');
  expect(team.reply).toContain('“business permit”');
  expect(team.links).toEqual([{label:'Professional profile',url:bio}]);
  const owner=await ask('sino ba may ari nito at gano na katagal itong business nato?',{
   website_topics:['owner'],website_answers:[{topic:'gano na katagal itong business nato?',status:'missing',evidence:[]}],
  });
  expect(owner.reply).toContain('Mina Santos bilang makeup at hair artist');
  expect(owner.reply).toContain('Wala pong nakasaad kung sino ang may-ari.');
  expect(owner.reply).toContain('Los Angeles over the past decade');
  expect(owner.reply).toContain('Walang nakasaad na founding date');
  expect(owner.reply).not.toContain('Wala pong kumpirmadong detalye');
  const phone=await ask('anong contact details ang maibibigay mo sakin para direct akong makatawag sainyo?',{
   language:'en',website_topics:[],
  });
  expect(phone.reply).toMatch(/^Puwede po kayong tumawag sa 310\.555\.0118, ang nakalistang mobile number/);
  expect(phone.reply).toContain('310.555.0107');
  expect(phone.reply).toContain('makeup@example.org');
  expect(phone.remaining).toBe(1);
  expect(fixture.calls).toBe(5);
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
  const home='https://studio-one.com/', access=home+'visit';
  const text='The wheelchair entrance is on the east side beside the blue sign.';
  fixture.businessPages=[
   {url:home,title:'Studio One',text:'Studio One offers consultations at its Los Angeles facility.'},
   {url:access,title:'Visitor access',text},
  ];
  await fixture.sql`DELETE FROM rate_limits WHERE key LIKE 'ip:%'`;
  ai({business:{},services:[],staff:[],faqs:[],questions:[],warnings:[]});
  const staged=await ownerImport.POST(json('/api/owner/import',{slug:business.slug,url:home}));
  expect(staged.status).toBe(200);
  const draft=await staged.json();
  expect(draft.preview.websiteKnowledge).toHaveLength(2);
  const message='Saan ang entrance para sa wheelchair?';
  const id=websitePassages(draft.preview.websiteKnowledge,message).find(page=>page.url===access)!.id;
  const ask=async(slug:string,passageId=id)=>{
   fixture.nextResponse={status:'completed',output_text:'',output:[{type:'function_call',name:'get_business_facts',call_id:'website-evidence',arguments:JSON.stringify({fact_ids:[],needs_staff:false,language:'fil',localized_text:'',website_answers:[{topic:'entrance',status:'answered',evidence:[{passage_id:passageId,quote:text}]}]})}]};
   const response=await chat(json('/api/chat',{slug,session_id:randomUUID(),message}));
   expect(response.status).toBe(200);
   return response.json();
  };
  expect((await ask(business.slug)).reply).not.toContain(text);
  const publish={slug:business.slug,job_id:draft.job_id,revision:draft.revision,action:'finish'};
  expect((await ownerImport.PATCH(json('/api/owner/import',publish,'PATCH'))).status).toBe(400);
  const applied=await ownerImport.PATCH(json('/api/owner/import',{...publish,confirmed:true,excluded_website_pages:[home]},'PATCH'));
  expect(applied.status).toBe(200);
  const stored=(await fixture.sql`SELECT draft,status FROM import_jobs WHERE id=${draft.job_id}`)[0];
  expect(stored.status).toBe('applied');
  expect(stored.draft.websiteKnowledge.map((page:{url:string})=>page.url)).toEqual([access]);
  const publishedId=websitePassages(stored.draft.websiteKnowledge,message)[0].id;
  expect((await ask(business.slug,publishedId)).reply).toContain(`“${text}”\n\nSource · ${access}`);
  expect(fixture.lastAI.input[0].content).toContain(text);
  expect((await ask(other.slug,publishedId)).reply).not.toContain(text);
  expect(fixture.lastAI.input[0].content).not.toContain(text);
 });
});
describe('booking, human takeover and summaries',()=>{
 it('uses actual staff hours and prevents overlapping concurrent appointments',async()=>{
  const date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  await fixture.sql`UPDATE businesses SET open_days=ARRAY[1,2,3,4,5,6,7]::smallint[] WHERE id=${business.id}`;business.open_days=[1,2,3,4,5,6,7];
  const staff=(await fixture.sql`SELECT id FROM staff_members WHERE business_id=${business.id} LIMIT 1`)[0];const weekday=DateTime.fromISO(date).weekday;
  await fixture.sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${business.id},${staff.id},${weekday},'09:00','17:00') ON CONFLICT(staff_id,weekday) DO UPDATE SET start_time='09:00',end_time='17:00'`;
  const values={service_name:'Consultation',date,start_time:'10:00',customer_name:'Test Customer',customer_phone:'09123456789',customer_email:null};
  const attempts=await Promise.all([createBooking(business,values),createBooking(business,values)]);expect(attempts.filter(r=>r.success)).toHaveLength(1);
  const slots=await availableSlots(business,date,'Consultation');expect(slots.available_times).not.toContain('10:00');
 });
 it('reschedules and cancels appointments while restoring actual availability',async()=>{
  const row=(await fixture.sql`SELECT id FROM appointments WHERE business_id=${business.id} AND status='confirmed' LIMIT 1`)[0];
  const date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  expect((await rescheduleBooking(business,row.id,date,'12:00')).success).toBe(true);
  expect((await availableSlots(business,date,'Consultation')).available_times).not.toContain('12:00');
  expect((await cancelBooking(business,row.id)).success).toBe(true);
  expect((await availableSlots(business,date,'Consultation')).available_times).toContain('12:00');
 });
 it('renders verified live-chat facts and discards free-form invented business claims',async()=>{
  fixture.nextResponse={status:'completed',output_text:'The price is PHP 99999 and we are open 24 hours.',output:[]};
  const unsafe=await (await chat(json('/api/chat',{slug:business.slug,session_id:randomUUID(),message:'What is the price?'}))).json();expect(unsafe.reply).not.toContain('99999');expect(unsafe.reply).toContain('verified information');
  fixture.nextResponse={status:'completed',output_text:'',output:[{type:'function_call',name:'get_business_facts',call_id:'facts-test',arguments:JSON.stringify({fact_ids:[3],needs_staff:false})}]};
  const safe=await (await chat(json('/api/chat',{slug:business.slug,session_id:randomUUID(),message:'How much is consultation?'}))).json();expect(safe.reply).toContain('PHP 500');
 });
 it('phrases reviewed live facts naturally and redirects off-topic questions in Tagalog',async()=>{
  const session=randomUUID();
  const ask=async(message:string)=>(await chat(json('/api/chat',{slug:business.slug,session_id:session,message}))).json();
  ai({intent:'off_topic',fields:[],language:'fil'});
  const offTopic=await ask('Nagbebenta ba kayo ng bike dito?');
  expect(offTopic.reply).toContain('Wala po akong kumpirmadong detalye');
  expect(offTopic.reply).toContain(business.name);
  fixture.nextResponse={status:'completed',output_text:'',output:[{type:'function_call',name:'get_business_facts',call_id:'tagalog-facts',arguments:JSON.stringify({fact_ids:[3],needs_staff:false,language:'fil',localized_text:'PHP 500 po ang consultation.'})}]};
  expect((await ask('Magkano po ang consultation?')).reply).toBe('PHP 500 po ang consultation.');
  fixture.nextResponse.output[0].arguments=JSON.stringify({fact_ids:[3],needs_staff:false,language:'fil',localized_text:'PHP 99999 po ang consultation.'});
  const invalid=await ask('Sigurado po ba ang presyo?');
  expect(invalid.reply).toContain('PHP 500');
  expect(invalid.reply).not.toContain('99999');
  ai({intent:'urgent_care',fields:[],language:'fil'});
  expect((await ask('Urgent po ito. Ano ang diagnosis?')).reply).toContain('humingi agad ng tulong');
 });
 it('requires a signed customer confirmation and makes replay idempotent',async()=>{
  const session=randomUUID(),date=DateTime.now().setZone(business.timezone).plus({days:1}).toISODate()!;
  const values={service_name:'Consultation',date,start_time:'11:00',customer_name:'Confirmed Customer',customer_phone:'09123456789',customer_email:null,staff_name:null};
  fixture.nextResponse={status:'completed',output_text:'',output:[{type:'function_call',name:'create_appointment',call_id:'call-test',arguments:JSON.stringify(values)}]};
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
