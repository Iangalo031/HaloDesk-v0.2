import {beforeAll,afterAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {randomUUID,createHmac} from 'node:crypto';
import {DateTime} from 'luxon';
const fixture=vi.hoisted(()=>({sql:null as any,cookies:new Map<string,string>(),aiCalls:0,aiRequest:null as any,
 aiError:false,offerStock:false,aiResponder:null as ((request:any)=>unknown)|null,apiCalls:[] as {url:URL;init:RequestInit}[],
 sendError:false,sendReject:false,rejectMedia:false,debugApp:'123456',debugScopes:['whatsapp_business_management','whatsapp_business_messaging'],phoneId:'333',owner:null as any,business:null as any}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql,findBusiness:async(slug:string)=>(await fixture.sql`SELECT * FROM businesses WHERE slug=${slug} AND active=true`)[0]||null,getServices:async(id:string)=>fixture.sql`SELECT * FROM services WHERE business_id=${id} AND active=true ORDER BY name`}));
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>fixture.cookies.has(name)?{value:fixture.cookies.get(name)}:undefined})}));
vi.mock('openai',()=>({default:class{responses={create:async(request:any)=>{
 fixture.aiCalls++;fixture.aiRequest=request;
 if(fixture.aiError)throw Error('private provider failure');
 if(fixture.aiResponder)return await fixture.aiResponder(request);
 if(fixture.offerStock&&!request.input.some((message:any)=>message.type==='function_call_output')){
  expect(request.tools.some((tool:any)=>tool.name==='offer_stock_alert')).toBe(true);
  const evidence=JSON.parse(request.input[1].content).evidence;
  const fact=evidence.find((item:{text:string})=>item.text.includes('Poppy Top'));
  return {status:'completed',output_text:'',output:[{type:'function_call',name:'offer_stock_alert',call_id:'stock',
    arguments:JSON.stringify({product:'Poppy Top',variant:'White, size M',evidence_id:fact.id,language:'en'})}]};
 }
 return {status:'completed',output:[],output_text:JSON.stringify({parts:[{text:'Hi! Ano po ang maitutulong ko?',kind:'conversation',evidence_ids:[]}]}),usage:{input_tokens:100,output_tokens:20}};
}}}}));
import {makeOwnerToken,OWNER_COOKIE} from '@/lib/owner-auth';
import {createTrialWorkspace} from '@/lib/owner-onboarding';
import {createFacebookFlow,consumeFacebookFlow} from '@/lib/facebook/oauth';
import {sealFacebookToken,openFacebookToken} from '@/lib/facebook/token-crypto';
import {revokeFacebookSubject} from '@/lib/facebook/accounts';
import {channelTokenContext,connectFacebookChannel,facebookChannelAssets,createWhatsAppSignup,completeWhatsAppSignup} from '@/lib/channels';
import {enqueueMetaPayload,metaIncoming} from '@/lib/channel-webhook';
import {runChannelWorker,queueChannelStaffReply,channelText} from '@/lib/channel-worker';
import * as liveDesk from '@/app/api/owner/live-chat/route';
import {messengerSamples} from '@/lib/messenger-replies';
import * as webhook from '@/app/api/webhooks/meta/route';
import * as channelAPI from '@/app/api/owner/channels/route';
import {POST as setup} from '@/app/api/owner/setup/route';
import * as ownerConversations from '@/app/api/owner/conversations/route';
import {POST as publicChat} from '@/app/api/chat/route';
import {GET as publicSession} from '@/app/api/chat/session/route';
import {POST as publicStockAlert} from '@/app/api/chat/stock-alert/route';
import * as stockAlerts from '@/app/api/owner/stock-alerts/route';
let pg:PGlite;
const env={ADMIN_SESSION_SECRET:'owner-test-session-secret-at-least-32-characters',DATABASE_URL:'test-only',OPENAI_API_KEY:'mock-ai-key',HALODESK_FACEBOOK_ENABLED:'true',HALODESK_CHANNELS_ENABLED:'true',HALODESK_PUBLIC_SIGNUP_ENABLED:'true',HALODESK_BASE_URL:'https://halodesk.test',META_FACEBOOK_APP_ID:'123456',META_FACEBOOK_APP_SECRET:'private-meta-app-secret-1234567890',META_FACEBOOK_GRAPH_VERSION:'v99.0',META_TOKEN_ENCRYPTION_KEY:'ab'.repeat(32),META_WEBHOOK_VERIFY_TOKEN:'private-webhook-verify-token-1234567890',REMINDER_CRON_SECRET:'private-worker-secret-at-least-32-characters',META_WHATSAPP_CONFIG_ID:'12345'};
function op(strings:TemplateStringsArray,...values:any[]){const text=strings.reduce((a,s,i)=>a+s+(i<values.length?'$'+(i+1):''),'');return {text,values,then(resolve:any,reject:any){return pg.query(text,values).then(r=>r.rows).then(resolve,reject);},catch(reject:any){return pg.query(text,values).then(r=>r.rows).catch(reject);}};}
function json(path:string,data:unknown,method='POST',origin='https://halodesk.test'){return new Request('https://halodesk.test'+path,{method,headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)});}
function answer(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}
function meta(provider='messenger',asset='111',id='mid-'+randomUUID(),text='Can you help me with an order?',sender='444'){
 if(provider==='whatsapp')return {object:'whatsapp_business_account',entry:[{id:'999',changes:[{field:'messages',value:{metadata:{phone_number_id:asset},messages:[{id,from:sender,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:text}}]}}]}]};
 return {object:provider==='instagram'?'instagram':'page',entry:[{id:asset,messaging:[{sender:{id:sender},recipient:{id:asset},timestamp:Date.now(),message:{mid:id,text}}]}]};
}
function signed(payload:unknown,signature?:string){const raw=JSON.stringify(payload);return new Request('https://halodesk.test/api/webhooks/meta',{method:'POST',headers:{'x-hub-signature-256':signature||'sha256='+createHmac('sha256',env.META_FACEBOOK_APP_SECRET).update(raw).digest('hex')},body:raw});}
const sends=()=>fixture.apiCalls.filter(call=>call.url.pathname.endsWith('/messages')).map(call=>JSON.parse(String(call.init.body)));
function aiReply(text:string){return {status:'completed',output:[],output_text:JSON.stringify({parts:[{text,kind:'conversation',evidence_ids:[]}]})};}
function aiTool(name:string,args:object){return {status:'completed',output_text:'',output:[{type:'function_call',name,call_id:'tool-'+name,arguments:JSON.stringify(args)}]};}
async function providerAccess(){
 const sql=fixture.sql,owner=fixture.owner;
 const [identity]=await sql`INSERT INTO owner_oauth_identities(owner_user_id,provider,provider_subject) VALUES(${owner.id},'facebook','777') RETURNING id`;
 const scopes=['pages_show_list','pages_read_engagement','pages_manage_metadata','pages_messaging','instagram_basic','instagram_manage_messages'];
 await sql`INSERT INTO owner_facebook_connections(owner_user_id,identity_id,user_token_encrypted,expires_at,scopes) VALUES(${owner.id},${identity.id},${sealFacebookToken('OWNER_USER_TOKEN_PRIVATE',owner.id+':user')},now()+interval '1 day',${scopes})`;
 await sql`INSERT INTO owner_facebook_pages(owner_user_id,page_id,name,category,page_token_encrypted,expires_at) VALUES(${owner.id},'111','My Page','Retail',${sealFacebookToken('PAGE_TOKEN_PRIVATE',owner.id+':page:111')},now()+interval '1 day')`;
}
async function directChannel(provider='messenger',asset='111',auto=true,business=fixture.business){
 const [row]=await fixture.sql`INSERT INTO business_channels(business_id,provider,external_id,parent_id,display_name,token_encrypted,expires_at,connected_owner_id,meta_subject,subscribed,auto_reply,connected_at)
 VALUES(${business.id},${provider},${asset},${provider==='whatsapp'?'999':'111'},'My channel',${sealFacebookToken('CHANNEL_TOKEN_PRIVATE',channelTokenContext(business.id,provider as any,asset))},now()+interval '1 day',${fixture.owner.id},'777',true,${auto},now()-interval '5 minutes') RETURNING *`;return row;
}
beforeAll(async()=>{
 pg=new PGlite({extensions:{btree_gist,pgcrypto}});
 for(const name of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql','migrate-v0.7.sql','migrate-v0.8.4.sql','migrate-v0.9.4.sql','migrate-v0.9.5.sql','migrate-v0.9.11.sql','migrate-v0.9.13.sql','migrate-v0.9.14.sql','migrate-v0.9.25.sql','migrate-v0.9.27.sql','migrate-v0.9.28.sql','migrate-v0.9.33.sql','migrate-v0.9.34.sql','migrate-v0.9.35.sql','migrate-v0.9.36.sql'])await pg.exec(readFileSync('db/'+name,'utf8'));
 const sql:any=op;sql.transaction=async(queries:any[])=>pg.transaction(async tx=>{const result=[];for(const q of queries)result.push((await tx.query(q.text,q.values)).rows);return result;});fixture.sql=sql;
},30000);
afterAll(async()=>{await pg?.close();});
beforeEach(async()=>{
 for(const [key,value] of Object.entries(env))vi.stubEnv(key,value);
 fixture.cookies.clear();fixture.aiCalls=0;fixture.aiError=false;fixture.offerStock=false;fixture.aiResponder=null;fixture.aiRequest=null;fixture.apiCalls=[];fixture.sendError=false;fixture.sendReject=false;fixture.rejectMedia=false;fixture.debugApp='123456';fixture.debugScopes=['whatsapp_business_management','whatsapp_business_messaging'];fixture.phoneId='333';
 await fixture.sql`TRUNCATE business_channels,owner_facebook_connections,owner_oauth_identities,channel_signup_transactions,channel_worker_lease CASCADE`;
 fixture.owner=(await fixture.sql`INSERT INTO owner_users(display_name,email,password_hash,force_password_change) VALUES('New Owner',${randomUUID()+'@example.com'},NULL,false) RETURNING *`)[0];
 fixture.business=(await fixture.sql`INSERT INTO businesses(slug,name,category,description) VALUES(${'tenant-'+randomUUID()},'My shop','Retail & e-commerce','Clothing store') RETURNING *`)[0];
 await fixture.sql`INSERT INTO business_memberships(owner_user_id,business_id,role) VALUES(${fixture.owner.id},${fixture.business.id},'owner')`;
 fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(fixture.owner));
 vi.stubGlobal('fetch',vi.fn(async(input:URL|string,init:RequestInit={})=>{
  const url=new URL(input);fixture.apiCalls.push({url,init});
  if(url.origin==='https://halodesk.test')return new Response('',{status:202});
  expect(url.origin).toBe('https://graph.facebook.com');
  const path=url.pathname.replace('/v99.0/','');
  if(path==='oauth/access_token')return answer({access_token:'WHATSAPP_TOKEN_PRIVATE'});
  if(path==='debug_token')return answer({data:{is_valid:true,app_id:fixture.debugApp,user_id:'777',type:'SYSTEM_USER',expires_at:Math.floor(Date.now()/1000)+7200,scopes:fixture.debugScopes}});
  if(path==='111')return answer({id:'111',name:'My Page',instagram_business_account:{id:'222',username:'my.ig'}});
  if(path==='999/phone_numbers')return answer({data:[{id:fixture.phoneId,display_phone_number:'+639000000000',verified_name:'My WhatsApp',code_verification_status:'VERIFIED',platform_type:'CLOUD_API'}]});
  if(path.endsWith('/subscribed_apps')||path.endsWith('/register'))return answer({success:true});
  if(path.endsWith('/messages')){
   if(fixture.sendError)throw Error('network interrupted');
   if(fixture.sendReject)return answer({error:{code:190}},401);
   const sent=JSON.parse(String(init.body));
   if(fixture.rejectMedia&&(sent.message?.attachment||sent.message?.attachments))return answer({error:{code:100}},400);
   return answer(sent.messaging_product==='whatsapp'?{messages:[{id:'sent-'+randomUUID()}]}:{message_id:'sent-'+randomUUID()});
  }
  throw Error('Unexpected request '+path);
 }));
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('OAuth trial and asset ownership',()=>{
 it('atomically creates one 14-day, 30-conversation trial and prevents parallel or deleted-workspace regrants',async()=>{
  const attempts=await Promise.allSettled([createTrialWorkspace(fixture.owner,'My trial','Retail','Asia/Manila'),createTrialWorkspace(fixture.owner,'Another trial','Retail','Asia/Manila')]);
  expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  const [grant]=await fixture.sql`SELECT * FROM owner_trial_workspaces WHERE owner_user_id=${fixture.owner.id}`;expect(grant.business_id).toBeTruthy();
  const [entitlement]=await fixture.sql`SELECT * FROM business_entitlements WHERE business_id=${grant.business_id}`;expect(entitlement).toMatchObject({plan:'free',status:'trial'});expect(new Date(entitlement.trial_ends_at).getTime()).toBeGreaterThan(Date.now()+13*86400000);
  const results=await Promise.all(Array.from({length:31},()=>fixture.sql`SELECT halodesk_claim_conversation(${grant.business_id}::uuid,${randomUUID()}::uuid) AS ok`));expect(results.filter(rows=>rows[0].ok)).toHaveLength(30);
  await fixture.sql`DELETE FROM businesses WHERE id=${grant.business_id}`;
  await expect(createTrialWorkspace(fixture.owner,'Retry trial','Retail','Asia/Manila')).rejects.toThrow('already has a trial');
 });
 it('requires a signed-in owner, same-origin request, and open enrollment for self-serve setup',async()=>{
  const body={name:'New shop',category:'Retail',timezone:'Asia/Manila'};
  expect((await setup(json('/api/owner/setup',body,'POST','https://bad.test'))).status).toBe(403);
  fixture.cookies.clear();expect((await setup(json('/api/owner/setup',body))).status).toBe(401);
  fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(fixture.owner));vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','false');expect((await setup(json('/api/owner/setup',body))).status).toBe(403);
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');expect((await setup(json('/api/owner/setup',body))).status).toBe(200);
 });
 it('binds Meta channel authorization to the initiating owner, workspace, browser and requested provider',async()=>{
  const flow=await createFacebookFlow('channels',fixture.owner,'',{businessId:fixture.business.id,provider:'instagram'}),url=new URL(flow.url);
  expect(url.searchParams.get('scope')).toContain('instagram_manage_messages');expect(url.searchParams.get('scope')).not.toContain('pages_messaging');
  const state=url.searchParams.get('state')!;await expect(consumeFacebookFlow(state,'a'.repeat(43))).rejects.toThrow('expired');
  expect(await consumeFacebookFlow(state,flow.browser)).toMatchObject({intent:'channels',business_id:fixture.business.id,channel_provider:'instagram',owner_user_id:fixture.owner.id});
  await expect(consumeFacebookFlow(state,flow.browser)).rejects.toThrow('already used');
  await expect(createFacebookFlow('channels',fixture.owner,'',{businessId:randomUUID(),provider:'messenger'})).rejects.toThrow('access changed');
 });
 it('keeps Page tokens private, rejects ungranted assets, verifies linked Instagram, and prevents cross-workspace routing',async()=>{
  await providerAccess();const assets=await facebookChannelAssets(fixture.owner.id,'messenger');expect(assets).toEqual([{id:'111',name:'My Page'}]);expect(JSON.stringify(assets)).not.toContain('TOKEN');
  await expect(connectFacebookChannel(fixture.owner,fixture.business.id,'messenger','987')).rejects.toThrow('authorized');expect(fixture.apiCalls).toHaveLength(0);
  await connectFacebookChannel(fixture.owner,fixture.business.id,'messenger','111');await connectFacebookChannel(fixture.owner,fixture.business.id,'instagram','111');
  const channels=await fixture.sql`SELECT * FROM business_channels WHERE business_id=${fixture.business.id} ORDER BY provider`;expect(channels.map((c:any)=>c.external_id)).toEqual(['222','111']);expect(channels.every((c:any)=>!c.auto_reply&&c.subscribed)).toBe(true);
  expect(JSON.stringify(channels)).not.toContain('PAGE_TOKEN_PRIVATE');expect(()=>openFacebookToken(channels[0].token_encrypted,channelTokenContext(randomUUID(),'instagram','222'))).toThrow();
  const [other]=await fixture.sql`INSERT INTO businesses(slug,name) VALUES(${'other-'+randomUUID()},'Other') RETURNING *`;await fixture.sql`INSERT INTO business_memberships(owner_user_id,business_id,role) VALUES(${fixture.owner.id},${other.id},'owner')`;
  await expect(connectFacebookChannel(fixture.owner,other.id,'messenger','111')).rejects.toThrow('another workspace');
 });
 it('requires owner review and known business information before enabling AI, and tenant-scopes disconnect',async()=>{
  const c=await directChannel('messenger','111',false);const body={slug:fixture.business.slug,id:c.id,enabled:true};
  expect((await channelAPI.PATCH(json('/api/owner/channels',body,'PATCH'))).status).toBe(409);
  expect((await channelAPI.PATCH(json('/api/owner/channels',{...body,reviewed:true},'PATCH'))).status).toBe(200);
  const leaked=JSON.stringify(await (await channelAPI.GET(new Request('https://halodesk.test/api/owner/channels?slug='+fixture.business.slug))).json());expect(leaked).not.toContain('token_encrypted');expect(leaked).not.toContain('CHANNEL_TOKEN_PRIVATE');
  const [outsider]=await fixture.sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES(NULL,'Outsider',NULL,false) RETURNING *`;fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(outsider));
  expect((await channelAPI.DELETE(json('/api/owner/channels',{slug:fixture.business.slug,id:c.id},'DELETE'))).status).toBe(403);expect(await fixture.sql`SELECT 1 FROM business_channels WHERE id=${c.id}`).toHaveLength(1);
 });
});

describe('WhatsApp Embedded Signup',()=>{
 async function finish(overrides:Record<string,any>={},browserWrong=false){const flow=await createWhatsAppSignup(fixture.owner,fixture.business.id);return completeWhatsAppSignup(fixture.owner,fixture.business.id,browserWrong?'x'.repeat(43):flow.browser,{state:flow.state,code:'provider-code',wabaId:'999',phoneId:'333',...overrides});}
 it('verifies the app, required scopes, authorized WABA and phone before encrypting its token',async()=>{
  await expect(finish({},true)).rejects.toThrow('expired');expect(fixture.apiCalls).toHaveLength(0);
  fixture.debugApp='wrong';await expect(finish()).rejects.toThrow('authorize WhatsApp');fixture.debugApp='123456';fixture.debugScopes=[];await expect(finish()).rejects.toThrow('authorize WhatsApp');
  fixture.debugScopes=['whatsapp_business_management','whatsapp_business_messaging'];fixture.phoneId='987';await expect(finish()).rejects.toThrow('verified phone');
  fixture.phoneId='333';await finish();const [channel]=await fixture.sql`SELECT * FROM business_channels WHERE provider='whatsapp'`;expect(channel.external_id).toBe('333');expect(channel.auto_reply).toBe(false);expect(channel.token_encrypted).not.toContain('WHATSAPP_TOKEN_PRIVATE');
 });
 it('consumes the signup once, registers only on an explicit PIN, and leaves coexistence registration alone',async()=>{
  const flow=await createWhatsAppSignup(fixture.owner,fixture.business.id),input={state:flow.state,code:'provider-code',wabaId:'999',phoneId:'333',pin:'123456'};
  await completeWhatsAppSignup(fixture.owner,fixture.business.id,flow.browser,input);
  expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/register'))).toHaveLength(1);
  await expect(completeWhatsAppSignup(fixture.owner,fixture.business.id,flow.browser,input)).rejects.toThrow('already used');
  fixture.apiCalls=[];await finish({pin:'123456',coexistence:true});expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/register'))).toHaveLength(0);
 });
});

describe('signed webhooks, shared AI, outbox and staff takeover',()=>{
 it('verifies the raw-body signature and challenge before accepting a durable, deduplicated event',async()=>{
  await directChannel();const payload=meta();expect((await webhook.POST(signed(payload,'sha256='+'0'.repeat(64)))).status).toBe(403);expect(await fixture.sql`SELECT * FROM channel_incoming`).toHaveLength(0);
  expect((await webhook.POST(signed(payload))).status).toBe(200);expect((await webhook.POST(signed(payload))).status).toBe(200);expect(await fixture.sql`SELECT * FROM channel_incoming`).toHaveLength(1);
  const challenge=new URL('https://halodesk.test/api/webhooks/meta');challenge.search=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':env.META_WEBHOOK_VERIFY_TOKEN,'hub.challenge':'12345'}).toString();expect(await (await webhook.GET(new Request(challenge))).text()).toBe('12345');challenge.searchParams.set('hub.verify_token','wrong');expect((await webhook.GET(new Request(challenge))).status).toBe(403);
 });
 it('preserves order within a provider batch and ignores events from before the current connection',async()=>{
  await directChannel();const payload=meta() as any,first=payload.entry[0].messaging[0];first.message.mid='first';first.message.text='First question';
  payload.entry[0].messaging.push({...first,timestamp:first.timestamp+1,message:{mid:'second',text:'Second question'}});
  expect(await enqueueMetaPayload(payload)).toBe(2);await runChannelWorker();
  const messages=await fixture.sql`SELECT content FROM messages WHERE business_id=${fixture.business.id} AND role='user' ORDER BY id`;
  expect(messages.map((row:any)=>row.content)).toEqual(['First question','Second question']);
  await fixture.sql`UPDATE business_channels SET connected_at=now()+interval '1 minute'`;
  expect(await enqueueMetaPayload(meta())).toBe(0);
 });
 it('ignores echoes and mismatched WABA or recipient IDs',async()=>{
  const echo=meta() as any;echo.entry[0].messaging[0].message.is_echo=true;expect(metaIncoming(echo)).toHaveLength(0);
  const wrong=meta() as any;wrong.entry[0].messaging[0].recipient.id='987';expect(metaIncoming(wrong)).toHaveLength(0);
  await directChannel('whatsapp','333');const payload=meta('whatsapp','333') as any;payload.entry[0].id='987';expect(await enqueueMetaPayload(payload)).toBe(0);
 });
 it.each([['messenger','111'],['instagram','222'],['whatsapp','333']])('uses the existing grounded AI and sends one real %s API request',async(provider,asset)=>{
  await directChannel(provider,asset);await enqueueMetaPayload(meta(provider,asset));await runChannelWorker();
  expect(fixture.aiCalls).toBe(1);expect(fixture.aiRequest.model).toBe('gpt-4.1-mini');expect(fixture.aiRequest.input[0].content).toContain('reviewed business evidence');expect(fixture.aiRequest.input[0].content).toContain('text replies');
  const sent=fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/messages'));expect(sent).toHaveLength(1);expect(sent[0].init.headers).toMatchObject({Authorization:'Bearer CHANNEL_TOKEN_PRIVATE'});expect(JSON.parse(String(sent[0].init.body))).toMatchObject(provider==='whatsapp'?{to:'444',messaging_product:'whatsapp',text:{body:'Hi! Ano po ang maitutulong ko?'}}:{recipient:{id:'444'},message:{text:'Hi! Ano po ang maitutulong ko?'}});
  const [event]=await fixture.sql`SELECT * FROM channel_incoming`;expect(event.status).toBe('processed');expect(await fixture.sql`SELECT * FROM messages WHERE business_id=${fixture.business.id} AND session_id=${event.session_id}`).toHaveLength(2);
  expect((await fixture.sql`SELECT status FROM channel_outgoing`)[0].status).toBe('sent');await runChannelWorker();expect(fixture.aiCalls).toBe(1);expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/messages'))).toHaveLength(1);
 });
 it('sends published sample thumbnails first and uses gallery links only as a delivery fallback',async()=>{
  await directChannel();
  const sql=fixture.sql,id=fixture.business.id,slug=fixture.business.slug;
  await sql`UPDATE businesses SET category='Makeup artist' WHERE id=${id}`;
  const photo=(i:number)=>({url:'https://cdn.merchant-shop.com/look'+i+'.jpg',thumbnailUrl:'https://cdn.merchant-shop.com/thumb'+i+'.jpg'});
  const galleryUrl='https://merchant-shop.com/beauty';
  const draft={websiteKnowledge:[{title:'Beauty portfolio',url:galleryUrl,text:'Reviewed beauty portfolio with examples of our makeup looks.',galleryPhotos:[photo(1),photo(2),photo(3)]}]};
  const gallery=[{url:galleryUrl,name:'Beauty portfolio',photos:[photo(1),photo(2),photo(3)]}];
  for(const question of ['Do you have samples?','Hi, may samples ba kayo ng services nyo?','May sample pics?',
      'Patingin po ng sample pics','Meron po kayong sample pictures?','Can I see your work?']){
   expect(messengerSamples(question,gallery,draft.websiteKnowledge)?.galleries).toEqual(gallery);
  }
  for(const question of ['May sample photos kayo at pwede mag-book bukas?',
      'Can I see a picture of it?','Please do not send sample pictures']){
   expect(messengerSamples(question,gallery,draft.websiteKnowledge)).toBeNull();
  }
  await sql`INSERT INTO import_jobs(business_id,owner_user_id,filename,status,draft,applied_at)
    VALUES(${id},${fixture.owner.id},'Reviewed gallery','applied',${JSON.stringify(draft)}::jsonb,now())`;
  await webhook.POST(signed(meta('messenger','111','greeting','boss')));
  await webhook.POST(signed(meta('messenger','111','samples','may sample pictures kayo?')));
  await runChannelWorker();
  expect(sends()).toHaveLength(3);
  expect(sends()[0].message.text).toBe('Hi po! 👋 Anong maitutulong namin?');
  expect(sends()[2].message.text).toBe('Oo, heto ang ilang sample ng work namin.');
  expect(sends()[1].message.attachments).toEqual([1,2,3].map(i=>({type:'image',payload:{url:photo(i).thumbnailUrl}})));
  expect(fixture.aiCalls).toBe(0);
  const [session]=await sql`SELECT session_id FROM channel_conversations WHERE business_id=${id}`;
  const url='https://halodesk.test/api/owner/conversations?slug='+slug+'&session_id='+session.session_id;
  expect((await (await ownerConversations.GET(new Request(url))).json()).messages.at(-1)).toMatchObject({delivery_status:'sent',media_status:'sent'});

  fixture.rejectMedia=true;
  await webhook.POST(signed(meta('messenger','111','samples-again','May mga sample photos ba kayo?')));
  await runChannelWorker();
  const [last]=await sql`SELECT status,media_status FROM channel_outgoing WHERE business_id=${id} ORDER BY created_at DESC LIMIT 1`;
  expect(last).toEqual({status:'sent',media_status:'failed'});
  await runChannelWorker();
  expect(sends()).toHaveLength(6);
  expect(sends()[3].message.attachments).toBeTruthy();
  expect(sends()[4].message.attachment).toBeTruthy();
  expect(sends()[5].message.text).toContain(galleryUrl);
  expect(fixture.aiCalls).toBe(0);
 });
 it('uses the specific reviewed product thumbnail in a Messenger photo card',async()=>{
  await directChannel();
  const sql=fixture.sql,productUrl='https://merchant-shop.com/products/poppy-top',thumbnailUrl='https://cdn.merchant-shop.com/poppy-small.jpg';
  const products=[{name:'Poppy Top',url:productUrl,category:'Clothing',description:'Top with a supportive fit',
    photo:{url:'https://cdn.merchant-shop.com/poppy.jpg',thumbnailUrl,source:{url:productUrl,checkedAt:new Date().toISOString()}}}];
  await sql`INSERT INTO import_jobs(business_id,owner_user_id,filename,status,draft,applied_at)
    VALUES(${fixture.business.id},${fixture.owner.id},'Reviewed product','applied',${JSON.stringify({products})}::jsonb,now())`;
  fixture.aiResponder=request=>{
   expect(request.text.format.schema.required).toContain('product_ids');
   const [product]=JSON.parse(request.input[1].content).evidence.filter((fact:{id:string})=>fact.id.startsWith('P'));
   return {status:'completed',output:[],output_text:JSON.stringify({product_ids:[product.id],
    parts:[{text:'Here is the Poppy Top.',kind:'supported',evidence_ids:[product.id]}]})};
  };
  await webhook.POST(signed(meta('messenger','111','item-photo','Can you show a picture of the Poppy Top?')));
  await runChannelWorker();
  expect(sends()).toHaveLength(2);
  expect(sends()[0].message.attachment).toEqual({type:'image',payload:{url:thumbnailUrl}});
  expect(sends()[1].message.text).toBe('Here is the Poppy Top.');
 });
 it('answers ordinary questions from the website and explains when booking is unfinished',async()=>{
  vi.stubEnv('HALODESK_BUSINESS_SYNC_ENABLED','true');
  await directChannel();
  const sql=fixture.sql,id=fixture.business.id,site='https://studio-one.com/';
  await sql`UPDATE businesses SET category='Makeup artist',hours_verified=false WHERE id=${id}`;
  const knowledge=[{url:site+'services',title:'Services',text:'Bridal Makeup includes hair styling and a trial consultation.'}];
  await sql`INSERT INTO business_sync_runs(business_id,source,website_url,status,published_at,knowledge)
    VALUES(${id},'website',${site},'published',now(),${JSON.stringify(knowledge)}::jsonb)`;
  await webhook.POST(signed(meta('messenger','111','unfinished-booking','pwede bakong mag pa book bukas?')));
  await runChannelWorker();
  expect(sends().at(-1).message.text).toContain('Kailangan pang kumpirmahin');
  expect(fixture.aiCalls).toBe(0);
  fixture.aiResponder=request=>{
   const context=JSON.parse(request.input[1].content);
   const fact=context.evidence.find((item:any)=>item.text.includes('trial consultation'));
   expect(fact).toBeDefined();
   expect(context.bookable_services).toEqual([]);
   expect(request.tools.some((tool:any)=>tool.name==='create_appointment')).toBe(false);
   return {status:'completed',output:[],output_text:JSON.stringify({parts:[
    {text:'Bridal Makeup includes a trial consultation.',kind:'supported',evidence_ids:[fact.id]},
   ]})};
  };
  await webhook.POST(signed(meta('messenger','111','published-info','Does bridal makeup include a trial?')));
  await runChannelWorker();
  expect(sends().at(-1).message.text).toBe('Bridal Makeup includes a trial consultation.');
  expect(fixture.aiCalls).toBe(1);
 });
 it('checks real openings, sends the matching samples and books only after Messenger confirmation',async()=>{
  await directChannel();
  const sql=fixture.sql,id=fixture.business.id,zone='America/Los_Angeles';
  const tomorrow=DateTime.now().setZone(zone).plus({days:1});
  await sql`UPDATE businesses SET category='Makeup artist',timezone=${zone},open_days='{1,2,3,4,5,6,7}',hours_verified=true,open_time='09:00',close_time='17:00' WHERE id=${id}`;
  await sql`INSERT INTO services(business_id,name,price,currency,duration_minutes,price_note,duration_note)
    VALUES(${id},'Hairstyle/Updos',NULL,NULL,60,'USD 200–500','45–60 minutes'),
          (${id},'Extended Bridal Package',500,'USD',180,'','')`;
  const [staff]=await sql`INSERT INTO staff_members(business_id,name) VALUES(${id},'Test stylist') RETURNING id`;
  await sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${id},${staff.id},${tomorrow.weekday},'13:30','16:00')`;
  const photo='https://static.wixstatic.com/media/demo_hair.jpg/v1/fill/w_49,h_62,q_80,enc_avif/demo_hair.jpg';
  const draft={websiteKnowledge:[{title:'Wedding portfolio',url:'https://studio-one.com/events',text:'Reviewed work samples.',galleryPhotos:[
   {url:'https://studio-one.com/other.jpg',alt:'Beauty makeup'}, {url:photo,alt:'Suzanne Hairstyle 0425'},
  ]}]};
  await sql`INSERT INTO import_jobs(business_id,owner_user_id,filename,status,draft,applied_at)
    VALUES(${id},${fixture.owner.id},'Reviewed gallery','applied',${JSON.stringify(draft)}::jsonb,now())`;

  const message=async(mid:string,text:string,sender='444')=>{
   const response=await webhook.POST(signed(meta('messenger','111',mid,text,sender)));
   expect(response.status).toBe(200);await runChannelWorker();
  };
  await message('ask-tomorrow','pwede bakong mag pa book para bukas?');
  expect(sends().at(-1).message.text).toContain('Anong service');
  await message('available-services','ano ba mga services na available para bukas?');
  expect(sends().at(-1).message.text).toContain('Hairstyle/Updos');
  expect(sends().at(-1).message.text).not.toContain('Extended Bridal');
  await message('choose-time','mag papa book sana ako ng hairstyle bukas 3pm');
  expect(sends().at(-1).message.text).toMatch(/3:00 PM.*I-send ang pangalan/);
  await message('hairstyle-photos','pwedeng makita ang mga samples nyo ng hairstyles?');
  expect(sends().at(-2).message.attachment).toEqual({type:'image',payload:{
   url:'https://static.wixstatic.com/media/demo_hair.jpg/v1/fit/w_720,h_900/file.jpg',
  }});
  expect(sends().at(-1).message.text).toBe('Oo, heto ang ilang sample ng work namin.');
  await message('review-booking','Test Guest, +1 650 555 0100');
  const reviewMessage=sends().at(-1).message;
  expect(reviewMessage.text).toContain('phone ending 0100');
  expect(reviewMessage.text).toContain('Kukumpirmahin ng business ang final na presyo.');
  expect(reviewMessage.text).not.toContain('+1 650 555 0100');
  expect(reviewMessage.quick_replies).toHaveLength(2);
  const [review]=await sql`SELECT id,status FROM messenger_booking_reviews WHERE business_id=${id}`;
  expect(review.status).toBe('pending');
  expect(await sql`SELECT id FROM appointments WHERE business_id=${id}`).toHaveLength(0);
  const code=review.id.slice(0,8);
  await message('different-sender','Confirm booking '+code,'555');
  expect(sends().at(-1).message.text).toContain('unavailable');
  expect(await sql`SELECT id FROM appointments WHERE business_id=${id}`).toHaveLength(0);
  const confirmation=meta('messenger','111','quick-confirm','Confirm booking') as any;
  confirmation.entry[0].messaging[0].message.quick_reply={payload:reviewMessage.quick_replies[0].payload};
  await webhook.POST(signed(confirmation));await runChannelWorker();
  expect(sends().at(-1)).toMatchObject({recipient:{id:'444'},message:{text:expect.stringContaining('Confirmed na ang appointment')}});
  const sendCount=sends().length;
  await webhook.POST(signed(confirmation));await runChannelWorker();
  expect(sends()).toHaveLength(sendCount);
  await message('typed-confirm','Confirm booking '+code);
  expect(sends().at(-1).message.text).toContain('Confirmed na');
  expect(await sql`SELECT id FROM appointments WHERE business_id=${id}`).toEqual([{id:review.id}]);
  expect((await sql`SELECT status,details FROM messenger_booking_reviews WHERE id=${review.id}`)[0]).toEqual({status:'confirmed',details:null});
  expect(fixture.aiCalls).toBe(0);
 });
 it('routes an explicit request to an available agent and delivers staff replies to the original Messenger sender',async()=>{
  await directChannel();
  const slug=fixture.business.slug, endpoint='/api/owner/live-chat', sql=fixture.sql;
  const desk=(action:string,values:object={})=>liveDesk.POST(json(endpoint,{slug,action,...values}));
  const message=async(mid:string,text:string,sender='444')=>{
   await webhook.POST(signed(meta('messenger','111',mid,text,sender)));
   await runChannelWorker();
  };
  await message('agent-offline','pwede bakong kumausap ng tunay na tao?','555');
  expect(sends().at(-1)).toMatchObject({recipient:{id:'555'},message:{text:expect.stringContaining('Walang online na agent')}});
  expect(await sql`SELECT status FROM live_chat_requests WHERE business_id=${fixture.business.id}`).toEqual([{status:'offline'}]);
  await message('still-help','What are your store hours?','555');
  expect(fixture.aiCalls).toBe(1);
  expect((await desk('heartbeat',{available:true})).status).toBe(200);
  await message('agent-online','no gusto ko sana makausap ang isang agents nyo');
  expect(sends().at(-1)).toMatchObject({recipient:{id:'444'},message:{text:expect.stringContaining('Naipadala ko ang request mo')}});
  const overview=await (await desk('heartbeat')).json();
  const ticket=overview.alerts.find((item:any)=>item.status==='offered').id;
  expect((await desk('accept',{ticket})).status).toBe(200);
  const before=sends().length;
  await message('for-staff','I’m looking for an order update.');
  expect(sends()).toHaveLength(before);
  const reply={ticket,reply_id:randomUUID(),content:'Hi, I’m here to help with your order.'};
  expect(await (await desk('reply',reply)).json()).toEqual({ok:true,delivery:'queued'});
  expect((await desk('reply',reply)).status).toBe(200);
  await runChannelWorker();
  expect(sends()).toHaveLength(before+1);
  expect(sends().at(-1)).toMatchObject({recipient:{id:'444'},message:{text:reply.content}});
  const thread=await (await liveDesk.GET(new Request('https://halodesk.test'+endpoint+'?slug='+slug+'&ticket='+ticket))).json();
  expect(thread.ticket.channel).toBe('messenger');
  expect(thread.messages.at(-1)).toMatchObject({role:'staff',delivery_status:'sent',content:reply.content});
  const [session]=await sql`SELECT session_id FROM live_chat_requests WHERE id=${ticket}`;
  await sql`UPDATE channel_conversations SET last_customer_message_at=now()-interval '25 hours' WHERE session_id=${session.session_id}`;
  expect((await desk('reply',{...reply,reply_id:randomUUID()})).status).toBe(409);
  expect(await sql`SELECT 1 FROM messages WHERE session_id=${session.session_id} AND role='staff'`).toHaveLength(1);
  expect(fixture.aiCalls).toBe(1);
 });
 it('offers other real times for a full slot at a different kind of business',async()=>{
  await directChannel();
  const sql=fixture.sql,id=fixture.business.id,zone='Asia/Manila';
  const date=DateTime.now().setZone(zone).plus({days:1});
  await sql`UPDATE businesses SET category='Bicycle repair workshop',timezone=${zone},hours_verified=true,open_days='{1,2,3,4,5,6,7}' WHERE id=${id}`;
  const [staff]=await sql`INSERT INTO staff_members(business_id,name) VALUES(${id},'Technician') RETURNING id`;
  await sql`INSERT INTO services(business_id,name,price,currency,duration_minutes) VALUES(${id},'Bike Tune-Up',900,'PHP',60)`;
  await sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${id},${staff.id},${date.weekday},'09:00','17:00')`;
  await sql`INSERT INTO staff_blocks(business_id,staff_id,starts_at,ends_at)
    VALUES(${id},${staff.id},${date.set({hour:15,minute:0,second:0,millisecond:0}).toISO()},${date.set({hour:16,minute:0,second:0,millisecond:0}).toISO()})`;
  await webhook.POST(signed(meta('messenger','111','blocked-slot','Can I book a Bike Tune-Up tomorrow at 3pm?')));
  await runChannelWorker();
  expect(sends().at(-1).message.text).toContain('3:00 PM is unavailable');
  expect(sends().at(-1).message.text).toContain('4:00 PM');
  expect(sends().at(-1).message.text).not.toContain('phone');
  expect(await sql`SELECT id FROM appointments WHERE business_id=${id}`).toHaveLength(0);
  expect(fixture.aiCalls).toBe(0);
 });
 it('delivers a short fallback after a model failure without re-queueing the turn',async()=>{
  await directChannel();fixture.aiError=true;
  await enqueueMetaPayload(meta());await runChannelWorker();
  expect(fixture.aiCalls).toBe(1);
  expect(sends()).toHaveLength(1);
  expect(sends()[0].message.text).toContain('Which service or detail');
  expect((await fixture.sql`SELECT status,attempts FROM channel_incoming`)[0]).toEqual({status:'processed',attempts:1});
 });
 it('lets another thread get a reply while keeping sequential delivery within the slower thread',async()=>{
  await directChannel();
  let release!:()=>void,markStarted!:()=>void;
  const firstStarted=new Promise<void>(resolve=>{markStarted=resolve;});
  const unblock=new Promise<void>(resolve=>{release=resolve;});
  fixture.aiResponder=async request=>{
   const question=request.input.at(-1).content;
   if(question==='Slow question'){markStarted();await unblock;}
   return aiReply(question+' answered.');
  };
  await enqueueMetaPayload(meta('messenger','111','slow','Slow question'));
  const first=runChannelWorker();
  try{
   await Promise.race([firstStarted,first.then(()=>{throw new Error('The first chat did not reach AI.');})]);
   await enqueueMetaPayload(meta('messenger','111','same-thread','Next question'));
   await enqueueMetaPayload(meta('messenger','111','other-thread','Other question','555'));
   await runChannelWorker();
   expect(sends()).toEqual([expect.objectContaining({recipient:{id:'555'},message:{text:'Other question answered.'}})]);
  }finally{release();await first;}
  expect(sends().slice(1).map(send=>send.message.text)).toEqual(['Slow question answered.','Next question answered.']);
 });
 it('keeps paused-channel messages in the owner inbox and sends staff replies through the same channel',async()=>{
  await directChannel('messenger','111',false);await enqueueMetaPayload(meta());await runChannelWorker();expect(fixture.aiCalls).toBe(0);
  const [event]=await fixture.sql`SELECT * FROM channel_incoming`;
  const response=await ownerConversations.POST(json('/api/owner/conversations',{slug:fixture.business.slug,session_id:event.session_id,action:'reply',content:'Our team is here.'}));expect(await response.json()).toMatchObject({ok:true,mode:'human',delivery:'queued'});
  await runChannelWorker();expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/messages'))).toHaveLength(1);
  const history=await (await ownerConversations.GET(new Request(`https://halodesk.test/api/owner/conversations?slug=${fixture.business.slug}&session_id=${event.session_id}`))).json();expect(history.channel.provider).toBe('messenger');expect(history.messages.at(-1)).toMatchObject({role:'staff',delivery_status:'sent'});
  const threadUrl=`https://halodesk.test/api/owner/conversations?slug=${fixture.business.slug}&session_id=${event.session_id}&revision=${history.revision}`;
  expect((await (await ownerConversations.GET(new Request(threadUrl))).json()).unchanged).toBe(true);
  await fixture.sql`UPDATE channel_outgoing SET status='delivery_unknown',error='Provider confirmation pending' WHERE business_id=${fixture.business.id}`;
  const delivery=await (await ownerConversations.GET(new Request(threadUrl))).json();
  expect(delivery.revision).not.toBe(history.revision);expect(delivery.messages.at(-1).delivery_status).toBe('delivery_unknown');
  await fixture.sql`UPDATE business_channels SET auto_reply=true`;await enqueueMetaPayload(meta());await runChannelWorker();expect(fixture.aiCalls).toBe(0);
 });
 it('delivers a consented restock alert to the same Messenger recipient only within the reply window',async()=>{
  await directChannel();
  const sql=fixture.sql,id=fixture.business.id,slug=fixture.business.slug;
  await sql`UPDATE businesses SET stock_alerts_enabled=true WHERE id=${id}`;
  await sql`INSERT INTO business_faqs(business_id,question,answer)
    VALUES(${id},'Is Poppy Top available?','Poppy Top in White, size M, is out of stock.')`;
  fixture.offerStock=true;
  await webhook.POST(signed(meta('messenger','111','stock-question','Can I be notified for the Poppy Top?')));
  await runChannelWorker();
  fixture.offerStock=false;
  const sent=()=>fixture.apiCalls.filter(call=>call.url.pathname.endsWith('/messages')).map(call=>JSON.parse(String(call.init.body)));
  expect(sent()).toHaveLength(1);
  expect(sent()[0].message.text).toContain('reply Notify me');
  expect(await sql`SELECT 1 FROM stock_alert_requests WHERE business_id=${id}`).toHaveLength(0);
  const [offer]=await sql`SELECT session_id,token FROM stock_messenger_offers WHERE business_id=${id}`;
  expect((await publicStockAlert(json('/api/chat/stock-alert',{action:'subscribe',slug,session_id:offer.session_id,token:offer.token,consent:true}))).status).toBe(403);
  const aiCalls=fixture.aiCalls;
  await webhook.POST(signed(meta('messenger','111','stock-consent','Notify me')));
  await runChannelWorker();
  expect(fixture.aiCalls).toBe(aiCalls);
  expect(sent()[1].message.text).toContain('One alert is saved for Poppy Top');
  const [saved]=await sql`SELECT id,session_id,email,variant,delivery_channel FROM stock_alert_requests WHERE business_id=${id}`;
  expect(saved).toMatchObject({session_id:offer.session_id,email:null,variant:'White, size M',delivery_channel:'messenger'});
  const notify=()=>stockAlerts.POST(json('/api/owner/stock-alerts',{slug,id:saved.id,action:'notify',confirmed:true}));
  await sql`UPDATE channel_conversations SET last_customer_message_at=now()-interval '25 hours' WHERE business_id=${id}`;
  expect((await notify()).status).toBe(409);
  expect(sent()).toHaveLength(2);
  await sql`UPDATE channel_conversations SET last_customer_message_at=now() WHERE business_id=${id}`;
  expect(await (await notify()).json()).toEqual({status:'queued',channel:'messenger'});
  await runChannelWorker();
  expect(sent()).toHaveLength(3);
  expect(sent()[2]).toMatchObject({recipient:{id:'444'},messaging_type:'RESPONSE',message:{text:expect.stringContaining('Poppy Top (White, size M)')}});
  expect((await notify()).status).toBe(409);
  const result=await stockAlerts.GET(new Request('https://halodesk.test/api/owner/stock-alerts?slug='+slug));
  expect((await result.json()).requests).toEqual([expect.objectContaining({id:saved.id,status:'sent'})]);
 });
 it('blocks public chat/session access to private channel conversations and ignores client-supplied transport flags',async()=>{
  await directChannel('messenger','111',false);await enqueueMetaPayload(meta());await runChannelWorker();const [event]=await fixture.sql`SELECT * FROM channel_incoming`;
  const body={slug:fixture.business.slug,session_id:event.session_id,message:'Forged',channel:{eventId:event.id}};expect((await publicChat(json('/api/chat',body))).status).toBe(403);
  expect((await publicSession(new Request(`https://halodesk.test/api/chat/session?slug=${fixture.business.slug}&session_id=${event.session_id}`))).status).toBe(403);expect(fixture.aiCalls).toBe(0);
 });
 it('keeps retained channel transcripts private after disconnect removes routing records',async()=>{
  const channel=await directChannel('messenger','111',false);await enqueueMetaPayload(meta());await runChannelWorker();const [event]=await fixture.sql`SELECT * FROM channel_incoming`;
  expect((await channelAPI.DELETE(json('/api/owner/channels',{slug:fixture.business.slug,id:channel.id},'DELETE'))).status).toBe(200);
  expect(await fixture.sql`SELECT 1 FROM channel_conversations WHERE business_id=${fixture.business.id}`).toHaveLength(0);
  expect((await publicSession(new Request(`https://halodesk.test/api/chat/session?slug=${fixture.business.slug}&session_id=${event.session_id}`))).status).toBe(403);
  expect((await publicChat(json('/api/chat',{slug:fixture.business.slug,session_id:event.session_id,message:'Public injection'}))).status).toBe(403);
  expect((await ownerConversations.GET(new Request(`https://halodesk.test/api/owner/conversations?slug=${fixture.business.slug}&session_id=${event.session_id}`))).status).toBe(200);
 });
 it('does not blindly retry an unconfirmed send or a revoked token',async()=>{
  await directChannel();fixture.sendError=true;await enqueueMetaPayload(meta());await runChannelWorker();expect((await fixture.sql`SELECT status FROM channel_outgoing`)[0].status).toBe('delivery_unknown');await runChannelWorker();expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/messages'))).toHaveLength(1);
  fixture.sendError=false;fixture.sendReject=true;await enqueueMetaPayload(meta());await runChannelWorker();expect((await fixture.sql`SELECT status FROM channel_outgoing ORDER BY created_at DESC LIMIT 1`)[0].status).toBe('failed');
 });
 it('preserves the customer message when trial quota is exhausted and blocks sends after the 24-hour window',async()=>{
  await directChannel();await fixture.sql`INSERT INTO business_entitlements(business_id,plan,status,trial_ends_at) VALUES(${fixture.business.id},'free','trial',now()-interval '1 day')`;
  await enqueueMetaPayload(meta());await runChannelWorker();expect(fixture.aiCalls).toBe(0);const [event]=await fixture.sql`SELECT * FROM channel_incoming`;expect(event.status).toBe('failed');expect(await fixture.sql`SELECT 1 FROM messages WHERE business_id=${fixture.business.id} AND session_id=${event.session_id} AND role='user'`).toHaveLength(1);
  await fixture.sql`UPDATE businesses SET category='Makeup artist' WHERE id=${fixture.business.id}`;
  await enqueueMetaPayload(meta('messenger','111','expired-booking','Can I book for tomorrow?'));await runChannelWorker();
  expect((await fixture.sql`SELECT status FROM channel_incoming WHERE external_message_id='expired-booking'`)[0].status).toBe('failed');
  expect(await fixture.sql`SELECT 1 FROM messenger_booking_progress WHERE business_id=${fixture.business.id}`).toHaveLength(0);
  await fixture.sql`UPDATE channel_conversations SET last_customer_message_at=now()-interval '25 hours'`;
  await expect(queueChannelStaffReply(fixture.business.id,event.session_id,'Late reply')).rejects.toThrow('24-hour');expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/messages'))).toHaveLength(0);
 });
 it('delivers a clear usage-pause message without a provider call and still accepts requests for a person',async()=>{
  await directChannel();await fixture.sql`INSERT INTO business_ai_limits(business_id,daily_limit,monthly_limit) VALUES(${fixture.business.id},0,0)`;
  await enqueueMetaPayload(meta('messenger','111','budget-capped','What products do you sell?'));await runChannelWorker();
  expect(fixture.aiCalls).toBe(0);
  expect((await fixture.sql`SELECT status FROM channel_incoming WHERE external_message_id='budget-capped'`)[0].status).toBe('processed');
  expect(sends().some(message=>message.message?.text?.includes('temporarily paused'))).toBe(true);
  await enqueueMetaPayload(meta('messenger','111','request-person','Can I talk to a real agent?'));await runChannelWorker();
  expect(fixture.aiCalls).toBe(0);
  expect((await fixture.sql`SELECT status FROM channel_incoming WHERE external_message_id='request-person'`)[0].status).toBe('processed');
 });
 it('sends attachments to staff without asking the model to invent image understanding',async()=>{
  await directChannel();const payload=meta() as any;delete payload.entry[0].messaging[0].message.text;payload.entry[0].messaging[0].message.attachments=[{type:'image',payload:{url:'http://127.0.0.1/private'}}];await enqueueMetaPayload(payload);await runChannelWorker();expect(fixture.aiCalls).toBe(0);expect(fixture.apiCalls).toHaveLength(0);expect((await fixture.sql`SELECT mode FROM chat_controls WHERE business_id=${fixture.business.id}`)[0].mode).toBe('human');
 });
 it('revokes connected tokens on signed deauthorization and preserves business history across a migration rerun',async()=>{
  await providerAccess();await directChannel();await enqueueMetaPayload(meta());await runChannelWorker();
  await pg.exec(readFileSync('db/migrate-v0.9.5.sql','utf8'));expect(await fixture.sql`SELECT 1 FROM business_channels`).toHaveLength(1);
  await revokeFacebookSubject('777','event-'+randomUUID());expect(await fixture.sql`SELECT 1 FROM business_channels`).toHaveLength(0);expect(await fixture.sql`SELECT 1 FROM businesses WHERE id=${fixture.business.id}`).toHaveLength(1);expect(await fixture.sql`SELECT 1 FROM messages WHERE business_id=${fixture.business.id}`).toHaveLength(2);
 });
 it('keeps verified links readable while respecting each text transport limit',()=>{
  expect(channelText('View [**Girlie**](https://shop.com/products/girlie).','messenger')).toContain('Girlie (https://shop.com/products/girlie)');expect(channelText('A'.repeat(5000),'instagram').length).toBeLessThanOrEqual(1000);expect(channelText('A'.repeat(5000),'whatsapp').length).toBeLessThanOrEqual(4000);
 });
});
