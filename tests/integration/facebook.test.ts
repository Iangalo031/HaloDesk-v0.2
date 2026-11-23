import {beforeAll,afterAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {createHmac,createHash,randomUUID} from 'node:crypto';
import {exportJWK,generateKeyPair,SignJWT} from 'jose';
import {GOOGLE_FLOW_COOKIE,resolveGoogleOwner} from '@/lib/google-owner';
import {POST as startGoogle} from '@/app/api/auth/google/start/route';
import {GET as bridgeGoogle,POST as finishGoogle} from '@/app/api/auth/google/callback/route';
const fixture=vi.hoisted(()=>({sql:null as any,cookies:new Map<string,string>(),subject:'',email:null as string|null,scopes:['pages_show_list','pages_read_engagement'],pages:[{id:'111',name:'Test Page One',category:'Studio',access_token:'TEST_PAGE_TOKEN_PRIVATE'}],debugApp:'123456',debugType:'USER',valid:true as unknown,expires:0 as unknown,dataExpires:0 as unknown,wrongMe:false,apiCalls:[] as {url:URL;init:RequestInit}[],aiCalls:0}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql}));
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>fixture.cookies.has(name)?{value:fixture.cookies.get(name)}:undefined})}));
vi.mock('openai',()=>({default:class{responses={create:async()=>{fixture.aiCalls++;return {status:'completed',output_text:JSON.stringify({business:{name:'Test Page One',description:'Consultation studio',open_time:null,close_time:null,open_days:[],timezone:null},services:[{name:'Consultation',description:'General consultation',duration_minutes:30,price:500,currency:'PHP',price_mode:'exact',duration_mode:'exact',price_text:'PHP 500',duration_text:'30 minutes'}],staff:[],faqs:[],questions:[],warnings:[]}),output:[]};}}}}));
import {facebookReadiness,facebookConfig} from '@/lib/facebook/config';
import {createFacebookFlow,consumeFacebookFlow,FACEBOOK_FLOW_COOKIE} from '@/lib/facebook/oauth';
import {sealFacebookToken,openFacebookToken} from '@/lib/facebook/token-crypto';
import {verifiedFacebookProfile,managedFacebookPages} from '@/lib/facebook/graph';
import {getOwner,makeOwnerToken,OWNER_COOKIE,type OwnerUser} from '@/lib/owner-auth';
import {getPreview,PREVIEW_COOKIE} from '@/lib/preview-session';
import {hashToken} from '@/lib/request-security';
import {POST as start} from '@/app/api/auth/facebook/start/route';
import {GET as callback} from '@/app/api/auth/facebook/callback/route';
import {POST as deauthorize} from '@/app/api/auth/facebook/deauthorize/route';
import {GET as pagesStatus,DELETE as disconnect} from '@/app/api/owner/facebook/route';
import {POST as pageImport} from '@/app/api/owner/facebook/import/route';
import {POST as workspace} from '@/app/api/owner/facebook/workspace/route';
import {PATCH as review} from '@/app/api/preview/route';
import {POST as ownerPasswordLogin} from '@/app/api/owner/login/route';
import * as adminOwners from '@/app/api/admin/owners/route';
import {makeToken,ADMIN_COOKIE} from '@/lib/auth';
import {inspectFacebookSchema} from '@/lib/facebook/schema';
let pg:PGlite,sequence=10000,localOwner:OwnerUser;
const env={HALODESK_FACEBOOK_ENABLED:'true',META_FACEBOOK_APP_ID:'123456',META_FACEBOOK_APP_SECRET:'test-only-app-secret-never-return-12345',META_FACEBOOK_GRAPH_VERSION:'v99.0',META_TOKEN_ENCRYPTION_KEY:'ab'.repeat(32),HALODESK_BASE_URL:'https://halodesk.test',DATABASE_URL:'test-only',ADMIN_SESSION_SECRET:'test-only-owner-session-secret-at-least-32-characters',OPENAI_API_KEY:'test-only-ai-key',HALODESK_PUBLIC_PREVIEW_ENABLED:'false'};
function sqlOp(strings:TemplateStringsArray,...values:any[]){const text=strings.reduce((a,s,i)=>a+s+(i<values.length?'$'+(i+1):''),'');return {text,values,then(resolve:any,reject:any){return pg.query(text,values).then(r=>r.rows).then(resolve,reject);},catch(reject:any){return pg.query(text,values).then(r=>r.rows).catch(reject);}};}
function json(path:string,data:unknown,method='POST',previewToken=''){return new Request('https://halodesk.test'+path,{method,headers:{origin:'https://halodesk.test','content-type':'application/json',...(previewToken?{cookie:PREVIEW_COOKIE+'='+previewToken}:{})},body:JSON.stringify(data)});}
function meta(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}
async function loggedIn(intent:'login'|'pages'|'link'='pages',owner:OwnerUser|null=null){
 const flow=await createFacebookFlow(intent,owner,'https://facebook.com/Business');
 // Strict owner cookie is deliberately absent on the cross-site callback.
 fixture.cookies.clear();fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
 const response=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(flow.url).searchParams.get('state')+'&code=test-provider-code'));
 expect(response.status).toBe(200);
 const token=response.cookies.get(OWNER_COOKIE)?.value;expect(token).toBeTruthy();fixture.cookies.clear();fixture.cookies.set(OWNER_COOKIE,token!);
 return {owner:(await getOwner())!,response,token:token!};
}
async function imported(){const login=await loggedIn();const response=await pageImport(json('/api/owner/facebook/import',{pageId:'111',consent:true}));expect(response.status).toBe(200);return {...login,preview:await response.json(),previewToken:response.cookies.get(PREVIEW_COOKIE)!.value};}
beforeAll(async()=>{
 pg=new PGlite({extensions:{btree_gist,pgcrypto}});
 for(const file of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql','migrate-v0.7.sql','migrate-v0.8.4.sql','migrate-v0.9.4.sql','migrate-v0.9.5.sql','migrate-v0.9.11.sql','migrate-v0.9.13.sql','migrate-v0.9.14.sql','migrate-v0.9.36.sql'])await pg.exec(readFileSync('db/'+file,'utf8'));
 const sql:any=sqlOp;sql.transaction=async(queries:any[])=>pg.transaction(async tx=>{const result=[];for(const q of queries)result.push((await tx.query(q.text,q.values)).rows);return result;});fixture.sql=sql;
 localOwner=(await sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES('existing@example.com','Existing Owner','test-unused-password-hash',false) RETURNING *`)[0];
},30000);
afterAll(async()=>{await pg?.close();});
beforeEach(()=>{
 for(const [key,value] of Object.entries(env))vi.stubEnv(key,value);vi.stubEnv('META_FACEBOOK_CONFIG_ID','');vi.stubEnv('META_FACEBOOK_LOGIN_CONFIG_ID','');
 fixture.subject=String(++sequence);fixture.cookies.clear();fixture.email=null;fixture.scopes=['pages_show_list','pages_read_engagement'];fixture.debugApp='123456';fixture.debugType='USER';fixture.valid=true;fixture.wrongMe=false;fixture.expires=Math.floor(Date.now()/1000)+7200;fixture.dataExpires=fixture.expires;fixture.apiCalls=[];fixture.aiCalls=0;fixture.pages=[{id:'111',name:'Test Page One',category:'Studio',access_token:'TEST_PAGE_TOKEN_PRIVATE'}];
 vi.stubGlobal('fetch',vi.fn(async(input:URL|string,init:RequestInit={})=>{
  const url=new URL(input);fixture.apiCalls.push({url,init});expect(url.origin).toBe('https://graph.facebook.com');
  const path=url.pathname.replace('/v99.0/','');
  if(path==='oauth/access_token')return meta({access_token:(init.body as URLSearchParams).has('grant_type')?'TEST_LONG_USER_TOKEN_PRIVATE':'TEST_SHORT_USER_TOKEN_PRIVATE',expires_in:7200});
  if(path==='debug_token')return meta({data:{is_valid:fixture.valid,app_id:fixture.debugApp,type:fixture.debugType,user_id:fixture.subject,expires_at:fixture.expires,data_access_expires_at:fixture.dataExpires,scopes:fixture.scopes}});
  if(path==='me')return meta({id:fixture.wrongMe?'999999999':fixture.subject,name:'Facebook Test Owner',email:fixture.email});
  if(path==='me/accounts')return meta({data:fixture.pages});
  if(path==='111/posts')return meta({data:[{message:'Consultation PHP 500. Each consultation takes 30 minutes.',created_time:'2026-11-01T10:00:00Z'}]});
  if(path==='111'){
   const fields=url.searchParams.get('fields');if(fields==='id,name,link')return meta({id:'111',name:'Test Page One',link:'https://facebook.com/111'});
   return meta({[fields||'about']:fields==='about'?'Consultation studio. Consultation PHP 500 for 30 minutes.':fields==='hours'?{}:null});
  }
  return meta({error:{code:100}},400);
 }));
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('OAuth state, provider verification and owner identity',()=>{
 it('inspects the required OAuth schema using metadata and identifies a missing column',async()=>{
  expect((await inspectFacebookSchema(fixture.sql)).ready).toBe(true);
  await pg.exec('ALTER TABLE owner_users RENAME COLUMN display_name TO display_name_pending');
  try{
   const report=await inspectFacebookSchema(fixture.sql);
   expect(report.ready).toBe(false);expect(report.missingColumns).toContain('owner_users.display_name');
  }finally{await pg.exec('ALTER TABLE owner_users RENAME COLUMN display_name_pending TO display_name');}
 });
 it('correlates a provider exchange failure without exposing the authorization code or error body',async()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  try{
   const flow=await createFacebookFlow('login',null,'');fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
   vi.stubGlobal('fetch',vi.fn(async()=>meta({error:{code:100,error_subcode:36007,message:'DO_NOT_LOG_CLIENT_SECRET'}},400)));
   const response=await callback(new Request(facebookConfig().redirectUri+'?'+new URLSearchParams({state:new URL(flow.url).searchParams.get('state')!,code:'DO_NOT_LOG_AUTH_CODE'})));
   const location=new URL(response.headers.get('location')!),ref=location.searchParams.get('ref');
   expect(location.searchParams.get('error')).toBe('unavailable');expect(ref).toMatch(/^[a-f0-9]{16}$/);
   expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();expect(response.cookies.get(FACEBOOK_FLOW_COOKIE)?.maxAge).toBe(0);
   expect(JSON.parse(log.mock.calls[0][1])).toMatchObject({provider:'facebook',stage:'token_exchange',reference:ref,providerCode:100,providerSubcode:36007,httpStatus:400});
   expect(JSON.stringify(log.mock.calls)).not.toContain('DO_NOT_LOG');
  }finally{log.mockRestore();}
 });
 it('identifies an account database failure separately from a provider failure',async()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{}),normal=fixture.sql;
  try{
   const flow=await createFacebookFlow('login',null,'');fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
   const failing:any=(strings:TemplateStringsArray,...values:any[])=>{
    if(strings.join('').includes('FROM owner_oauth_identities i JOIN owner_users u'))throw Object.assign(new Error('DO_NOT_LOG_DATABASE_URL'),{code:'42P01'});
    return normal(strings,...values);
   };
   failing.transaction=normal.transaction;fixture.sql=failing;
   const response=await callback(new Request(facebookConfig().redirectUri+'?'+new URLSearchParams({state:new URL(flow.url).searchParams.get('state')!,code:'provider-code'})));
   expect(new URL(response.headers.get('location')!).searchParams.get('ref')).toMatch(/^[a-f0-9]{16}$/);
   expect(JSON.parse(log.mock.calls[0][1])).toMatchObject({provider:'facebook',stage:'account',sqlState:'42P01'});
   expect(JSON.stringify(log.mock.calls)).not.toContain('DO_NOT_LOG');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
  }finally{fixture.sql=normal;log.mockRestore();}
 });
 it('validates explicit configuration and uses fixed code-flow redirects with minimal permissions',async()=>{
  expect(facebookReadiness().ready).toBe(true);expect(facebookReadiness({...env,HALODESK_BASE_URL:'https://halodesk.test/path'}).ready).toBe(false);
  const login=await createFacebookFlow('login',null,'https://facebook.com/Page?secret=not-retained'),url=new URL(login.url);
  expect(url.origin).toBe('https://www.facebook.com');expect(url.searchParams.get('response_type')).toBe('code');expect(url.searchParams.get('redirect_uri')).toBe('https://halodesk.test/api/auth/facebook/callback');expect(url.searchParams.get('scope')).toBe('public_profile,email');
  const rows=await fixture.sql`SELECT * FROM facebook_oauth_transactions WHERE state_hash=${hashToken(url.searchParams.get('state')!)}`;expect(rows[0].source_hint).toBe('https://facebook.com/Page');expect(JSON.stringify(rows)).not.toContain(login.browser);
  vi.stubEnv('META_FACEBOOK_CONFIG_ID','888');vi.stubEnv('META_FACEBOOK_LOGIN_CONFIG_ID','777');
  expect(new URL((await createFacebookFlow('pages',null,'')).url).searchParams.get('config_id')).toBe('888');
  expect(new URL((await createFacebookFlow('login',null,'')).url).searchParams.get('config_id')).toBe('777');
 });
 it('requires same-origin initiation and sets a Lax, HttpOnly short-lived browser binding',async()=>{
  const bad=await start(new Request('https://halodesk.test/api/auth/facebook/start',{method:'POST',headers:{origin:'https://attacker.test'},body:'intent=login'}));expect(bad.status).toBe(403);expect(fixture.apiCalls).toHaveLength(0);
  const form=new FormData();form.set('intent','pages');const good=await start(new Request('https://halodesk.test/api/auth/facebook/start',{method:'POST',headers:{origin:'https://halodesk.test'},body:form}));expect(good.status).toBe(303);
  expect(good.cookies.get(FACEBOOK_FLOW_COOKIE)).toMatchObject({httpOnly:true,sameSite:'lax',maxAge:600});expect(good.headers.get('location')).not.toContain(env.META_FACEBOOK_APP_SECRET);
 });
 it('starts Facebook on the public browser origin when the adapter rewrites the request URL',async()=>{
  const response=await start(new Request('http://localhost:3000/api/auth/facebook/start',{method:'POST',headers:{origin:env.HALODESK_BASE_URL,'sec-fetch-site':'same-origin','x-forwarded-host':'attacker.test'},body:new URLSearchParams({intent:'login'})}));
  expect(response.status).toBe(303);
  const provider=new URL(response.headers.get('location')!);
  expect(provider.origin).toBe('https://www.facebook.com');
  expect(provider.searchParams.get('redirect_uri')).toBe(env.HALODESK_BASE_URL+'/api/auth/facebook/callback');
  expect(response.cookies.get(FACEBOOK_FLOW_COOKIE)).toBeDefined();
 });
 it('rejects alias, absent and cross-site browser origins even with a forged forwarded host',async()=>{
  const before=(await fixture.sql`SELECT count(*) AS n FROM facebook_oauth_transactions`)[0].n;
  const invalidHeaders:Record<string,string>[]=[
   {origin:'https://halodesk.netlify.app','sec-fetch-site':'same-origin'},
   {origin:'https://attacker.test','sec-fetch-site':'same-origin'},
   {origin:env.HALODESK_BASE_URL,'sec-fetch-site':'cross-site'},
   {'sec-fetch-site':'same-origin'}
  ];
  for(const headers of invalidHeaders){
   const response=await start(new Request('https://halodesk.netlify.app/api/auth/facebook/start',{method:'POST',headers:{...headers,'x-forwarded-host':'halodesk.test'},body:new URLSearchParams({intent:'login'})}));
   expect(response.status).toBe(403);expect(response.cookies.get(FACEBOOK_FLOW_COOKIE)).toBeUndefined();
   expect((await response.json()).signInUrl).toBe(env.HALODESK_BASE_URL+'/owner/login');
  }
  expect((await fixture.sql`SELECT count(*) AS n FROM facebook_oauth_transactions`)[0].n).toBe(before);
  expect(fixture.apiCalls).toHaveLength(0);
 });
 it('completes a rewritten Facebook callback using the fixed public redirect and verified browser state',async()=>{
  const flow=await createFacebookFlow('login',null,''),state=new URL(flow.url).searchParams.get('state')!;
  fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
  const response=await callback(new Request('http://localhost:3000/api/auth/facebook/callback?'+new URLSearchParams({state,code:'proxy-code'})));
  expect(response.status).toBe(200);expect(response.cookies.get(OWNER_COOKIE)).toBeDefined();
  const exchange=fixture.apiCalls.find(call=>call.url.pathname.endsWith('/oauth/access_token'))!;
  expect((exchange.init.body as URLSearchParams).get('redirect_uri')).toBe(env.HALODESK_BASE_URL+'/api/auth/facebook/callback');
  expect(await response.text()).not.toContain('proxy-code');
 });
 it('rejects a rewritten Facebook callback without its browser cookie before any provider exchange',async()=>{
  const flow=await createFacebookFlow('login',null,''),state=new URL(flow.url).searchParams.get('state')!;
  const response=await callback(new Request('http://localhost:3000/api/auth/facebook/callback?'+new URLSearchParams({state,code:'proxy-code'})));
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(env.HALODESK_BASE_URL+'/connect/facebook?error=expired');
  expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();expect(fixture.apiCalls).toHaveLength(0);
 });
 it('rejects wrong-browser state, consumes only once, and refuses expired flows',async()=>{
  const flow=await createFacebookFlow('login',null,''),state=new URL(flow.url).searchParams.get('state')!;
  await expect(consumeFacebookFlow(state,'x'.repeat(43))).rejects.toThrow('expired');expect(fixture.apiCalls).toHaveLength(0);
  expect((await consumeFacebookFlow(state,flow.browser)).intent).toBe('login');await expect(consumeFacebookFlow(state,flow.browser)).rejects.toThrow('already used');
  const expired=await createFacebookFlow('pages',null,'');const oldState=new URL(expired.url).searchParams.get('state')!;await fixture.sql`UPDATE facebook_oauth_transactions SET expires_at=now()-interval '1 second' WHERE state_hash=${hashToken(oldState)}`;
  await expect(consumeFacebookFlow(oldState,expired.browser)).rejects.toThrow('expired');
 });
 it('handles declined authorization without exchanging a code or signing anyone in',async()=>{
  const flow=await createFacebookFlow('login',null,'');fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
  const response=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(flow.url).searchParams.get('state')+'&error=access_denied&error_description=untrusted-secret'));
  expect(response.status).toBe(303);expect(response.headers.get('location')).toBe('https://halodesk.test/connect/facebook?error=denied');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();expect(fixture.apiCalls).toHaveLength(0);
 });
 it('checks token audience, USER type, expiry and the matching /me subject',async()=>{
  fixture.debugApp='999';await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
  fixture.debugApp='123456';fixture.debugType='SYSTEM_USER';await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
  fixture.debugType='USER';fixture.expires=1;await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
  fixture.expires=Math.floor(Date.now()/1000)+7200;fixture.wrongMe=true;await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
 });
 it('completes login for a live-verified USER token with zero expiry metadata',async()=>{
  fixture.expires=0;fixture.dataExpires=0;
  const {owner,response}=await loggedIn('login');
  expect(owner.active).toBe(true);expect(response.cookies.get(OWNER_COOKIE)).toBeDefined();
  expect((await response.text())).toContain('location.replace("/owner")');
 });
 it('stores a bounded encrypted Page authorization when Meta has no expiry date',async()=>{
  fixture.expires=0;fixture.dataExpires=0;
  const {owner}=await loggedIn('pages');
  const [row]=await fixture.sql`SELECT expires_at,user_token_encrypted FROM owner_facebook_connections WHERE owner_user_id=${owner.id}`;
  const deadline=new Date(row.expires_at).getTime();
  expect(deadline).toBeGreaterThan(Date.now()+59*24*60*60*1000);
  expect(deadline).toBeLessThanOrEqual(Date.now()+60*24*60*60*1000);
  expect(row.user_token_encrypted).not.toContain('TEST_LONG_USER_TOKEN_PRIVATE');
 });
 it('accepts numeric-string expiry metadata and respects the earlier data-access limit',async()=>{
  const now=Math.floor(Date.now()/1000);fixture.expires=String(now+7200);fixture.dataExpires=String(now+3600);
  const profile=await verifiedFacebookProfile('TEST_TOKEN_PRIVATE');
  expect(profile.expiresAt.getTime()).toBe((now+3600)*1000);
 });
 it('rejects invalid or non-USER identities even with a zero expiry sentinel',async()=>{
  fixture.expires=0;fixture.dataExpires=0;
  for(const valid of [false,'false',1]){fixture.valid=valid;await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');}
  fixture.valid=true;fixture.debugType='SYSTEM_USER';await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
  fixture.debugType='PAGE';await expect(verifiedFacebookProfile('TEST_TOKEN_PRIVATE')).rejects.toThrow('verification');
 });
 it('creates a passwordless owner without fabricating an email, grants no existing tenant membership, and bridges Strict cookies',async()=>{
  const {owner,response}=await loggedIn('login');expect(owner.email).toBeNull();expect(owner.password_hash).toBeNull();expect(owner.force_password_change).toBe(false);
  expect((await fixture.sql`SELECT 1 FROM business_memberships WHERE owner_user_id=${owner.id}`)).toHaveLength(0);
  expect(response.cookies.get(OWNER_COOKIE)?.sameSite).toBe('strict');expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
  const body=await response.text();expect(body).toContain("history.replaceState");expect(body).toContain('location.replace("/owner")');expect(body).not.toContain('test-provider-code');expect(body).not.toContain('TEST_LONG_USER_TOKEN_PRIVATE');
  expect(fixture.apiCalls.filter(c=>c.url.pathname.endsWith('/me/accounts'))).toHaveLength(0);
 });
 it('never merges by matching email; linking needs the existing authenticated owner and survives absent Strict callback cookies',async()=>{
  fixture.email='existing@example.com';const flow=await createFacebookFlow('login',null,'');fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
  const denied=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(flow.url).searchParams.get('state')+'&code=test-code'));
  expect(denied.headers.get('location')).toContain('error=link_required');expect((await fixture.sql`SELECT * FROM owner_oauth_identities WHERE provider_subject=${fixture.subject}`)).toHaveLength(0);
  const linked=await loggedIn('pages',localOwner);expect(linked.owner.id).toBe(localOwner.id);
  expect((await fixture.sql`SELECT owner_user_id FROM owner_oauth_identities WHERE provider_subject=${fixture.subject}`)[0].owner_user_id).toBe(localOwner.id);
 });
 it('refuses linking an identity to another owner and denies disabled accounts',async()=>{
  const first=await loggedIn('login');const flow=await createFacebookFlow('link',localOwner,'');fixture.cookies.clear();fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
  const conflict=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(flow.url).searchParams.get('state')+'&code=test-code'));expect(conflict.headers.get('location')).toContain('error=conflict');
  await fixture.sql`UPDATE owner_users SET active=false WHERE id=${first.owner.id}`;
  const next=await createFacebookFlow('login',null,'');fixture.cookies.clear();fixture.cookies.set(FACEBOOK_FLOW_COOKIE,next.browser);const blocked=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(next.url).searchParams.get('state')+'&code=test-code'));expect(blocked.cookies.get(OWNER_COOKIE)).toBeUndefined();
 });
 it('keeps owner login when Page permissions are declined, without fetching Page content',async()=>{
  fixture.scopes=[];const {owner,response}=await loggedIn('pages');expect(owner.active).toBe(true);expect(await response.text()).toContain('/owner/facebook?error=permissions');
  expect(fixture.apiCalls.some(c=>c.url.pathname.endsWith('/me/accounts'))).toBe(false);expect((await fixture.sql`SELECT * FROM owner_facebook_connections WHERE owner_user_id=${owner.id}`)).toHaveLength(0);
 });
});
describe('encrypted Page access, private review and safe workspace creation',()=>{
 it('authenticates encrypted tokens to their owner/Page context and keeps them out of the browser response',async()=>{
  const secret='TEST_TOKEN_NEVER_PUBLIC';const sealed=sealFacebookToken(secret,'owner-a:page:111');expect(sealed).not.toContain(secret);expect(openFacebookToken(sealed,'owner-a:page:111')).toBe(secret);
  expect(()=>openFacebookToken(sealed,'owner-b:page:111')).toThrow('Reconnect');expect(()=>openFacebookToken(sealed.slice(0,-2)+'xx','owner-a:page:111')).toThrow('Reconnect');
  const {owner}=await loggedIn();const result=await (await pagesStatus(new Request('https://halodesk.test/api/owner/facebook'))).json();expect(result.pages).toEqual([{id:'111',name:'Test Page One',category:'Studio'}]);
  for(const forbidden of ['TEST_PAGE_TOKEN_PRIVATE','TEST_LONG_USER_TOKEN_PRIVATE',env.META_FACEBOOK_APP_SECRET,env.META_TOKEN_ENCRYPTION_KEY])expect(JSON.stringify(result)).not.toContain(forbidden);
  const stored=(await fixture.sql`SELECT user_token_encrypted FROM owner_facebook_connections WHERE owner_user_id=${owner.id}`)[0];expect(stored.user_token_encrypted).not.toContain('TEST_LONG');
 });
 it('never follows provider pagination URLs outside the fixed Graph endpoint',async()=>{
  const calls:URL[]=[];vi.stubGlobal('fetch',vi.fn(async(input:URL)=>{calls.push(new URL(input));return meta(calls.length===1?{data:[],paging:{next:'http://169.254.169.254/metadata',cursors:{after:'cursor-safe'}}}:{data:[]});}));
  expect((await managedFacebookPages('TEST_TOKEN_PRIVATE')).pages).toEqual([]);expect(calls).toHaveLength(2);expect(calls.every(c=>c.origin==='https://graph.facebook.com'&&c.pathname==='/v99.0/me/accounts')).toBe(true);
 });
 it('requires Page ownership and consent before any Graph/AI import, and isolates other owners',async()=>{
  const a=await loggedIn();fixture.subject=String(++sequence);fixture.pages=[{id:'222',name:'Other Page',category:'Studio',access_token:'TEST_OTHER_PAGE_TOKEN'}];const b=await loggedIn();
  fixture.apiCalls=[];expect((await pageImport(json('/api/owner/facebook/import',{pageId:'111',consent:true}))).status).toBe(403);
  expect((await pageImport(json('/api/owner/facebook/import',{pageId:'222',consent:false}))).status).toBe(400);expect(fixture.apiCalls).toHaveLength(0);expect(fixture.aiCalls).toBe(0);
  expect((await (await pagesStatus(new Request('https://halodesk.test/api/owner/facebook'))).json()).pages.map((p:any)=>p.id)).toEqual(['222']);expect(a.owner.id).not.toBe(b.owner.id);
 });
 it('creates a review-only owner-bound preview, not public knowledge, even when anonymous previews are off',async()=>{
  const data=await imported();expect(data.preview.source_provider).toBe('facebook');expect(data.preview.reviewed).toBe(false);expect(fixture.aiCalls).toBe(1);
  expect((await fixture.sql`SELECT 1 FROM business_memberships WHERE owner_user_id=${data.owner.id}`)).toHaveLength(0);
  const cookieReq=new Request('https://halodesk.test/api/preview',{headers:{cookie:PREVIEW_COOKIE+'='+data.previewToken}});expect((await getPreview(cookieReq)).owner_user_id).toBe(data.owner.id);
  fixture.cookies.clear();await expect(getPreview(cookieReq)).rejects.toThrow('owner account');
  const other=(await fixture.sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES(NULL,'Other Owner',NULL,false) RETURNING *`)[0];fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(other));await expect(getPreview(cookieReq)).rejects.toThrow('owner account');
 });
 it('requires review and explicit creation, stages knowledge without publishing, and makes retries idempotent',async()=>{
  const data=await imported();const create=(revision:number)=>json('/api/owner/facebook/workspace',{revision,confirmed:true,name:'Reviewed Business',timezone:'Asia/Manila'},'POST',data.previewToken);
  expect((await workspace(create(data.preview.revision))).status).toBe(409);
  const approved=await review(json('/api/preview',{revision:data.preview.revision,reviewed:true,draft:data.preview.draft},'PATCH',data.previewToken));expect(approved.status).toBe(200);const current=await approved.json();expect(current.source_provider).toBe('facebook');
  expect((await workspace(create(data.preview.revision))).status).toBe(409);
  const created=await workspace(create(current.revision));expect(created.status).toBe(200);const result=await created.json();
  const business=(await fixture.sql`SELECT * FROM businesses WHERE slug=${result.slug}`)[0];expect(business.hours_verified).toBe(false);expect(business.open_days).toEqual([]);
  expect((await fixture.sql`SELECT * FROM services WHERE business_id=${business.id}`)).toHaveLength(0);
  expect((await fixture.sql`SELECT status FROM import_jobs WHERE business_id=${business.id}`)[0].status).toBe('review');
  expect((await fixture.sql`SELECT plan,status FROM business_entitlements WHERE business_id=${business.id}`)[0]).toMatchObject({plan:'free',status:'trial'});
  const retry=await workspace(create(current.revision));expect(retry.status).toBe(200);expect(await retry.json()).toMatchObject({slug:result.slug,existing:true});
 });
 it('disconnects only the current owner Page tokens and private imports while keeping owner identity',async()=>{
  const data=await imported();const response=await disconnect(new Request('https://halodesk.test/api/owner/facebook',{method:'DELETE',headers:{origin:'https://halodesk.test'}}));expect(response.status).toBe(200);
  expect((await fixture.sql`SELECT 1 FROM owner_facebook_connections WHERE owner_user_id=${data.owner.id}`)).toHaveLength(0);expect((await fixture.sql`SELECT 1 FROM owner_oauth_identities WHERE owner_user_id=${data.owner.id}`)).toHaveLength(1);expect(await getOwner()).not.toBeNull();
 });
});
describe('existing owner and admin compatibility',()=>{
 it('does not accept a local password for a Facebook-only owner',async()=>{
  fixture.email='facebook-only@example.com';const login=await loggedIn('login');expect(login.owner.password_hash).toBeNull();
  const response=await ownerPasswordLogin(json('/api/owner/login',{email:fixture.email,password:'arbitrary-password-123'}));expect(response.status).toBe(401);
 });
 it('requires platform admin authorization to assign/revoke a no-email owner by account ID',async()=>{
  const login=await loggedIn('login'),body={action:'assign',ownerId:login.owner.id,slug:'demo-dental'};
  expect((await adminOwners.POST(json('/api/admin/owners',body))).status).toBe(401);
  fixture.cookies.set(ADMIN_COOKIE,await makeToken());expect((await adminOwners.POST(json('/api/admin/owners',body))).status).toBe(200);
  expect((await adminOwners.DELETE(json('/api/admin/owners',{ownerId:login.owner.id,slug:'demo-dental'},'DELETE'))).status).toBe(200);
  expect((await fixture.sql`SELECT active FROM business_memberships WHERE owner_user_id=${login.owner.id}`)[0].active).toBe(false);
 });
 it('refuses a linking callback after the initiating owner session version changed',async()=>{
  const pending=(await fixture.sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES(NULL,'Pending Owner','test-unused-hash',false) RETURNING *`)[0];
  const flow=await createFacebookFlow('link',pending,'');await fixture.sql`UPDATE owner_users SET token_version=token_version+1 WHERE id=${pending.id}`;
  fixture.cookies.clear();fixture.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser);
  const response=await callback(new Request(facebookConfig().redirectUri+'?state='+new URL(flow.url).searchParams.get('state')+'&code=test-code'));
  expect(response.headers.get('location')).toContain('error=account');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
  expect((await fixture.sql`SELECT * FROM owner_oauth_identities WHERE owner_user_id=${pending.id}`)).toHaveLength(0);
 });
});
describe('signed Meta deauthorization',()=>{
 it('rejects forged signatures and processes valid revocation once without replaying it after a reconnect',async()=>{
  const data=await imported();
  function request(raw:string){return new Request('https://halodesk.test/api/auth/facebook/deauthorize',{method:'POST',body:new URLSearchParams({signed_request:raw})});}
  expect((await deauthorize(request('forged.invalid'))).status).toBe(403);expect(await getOwner()).not.toBeNull();
  const payload=Buffer.from(JSON.stringify({algorithm:'HMAC-SHA256',user_id:fixture.subject,issued_at:Math.floor(Date.now()/1000)})).toString('base64url');const signature=createHmac('sha256',env.META_FACEBOOK_APP_SECRET).update(payload).digest('base64url');const raw=signature+'.'+payload;
  vi.stubEnv('HALODESK_FACEBOOK_ENABLED','false');
  expect((await deauthorize(request(raw))).status).toBe(200);expect(await getOwner()).toBeNull();
  expect((await fixture.sql`SELECT 1 FROM owner_facebook_pages WHERE owner_user_id=${data.owner.id}`)).toHaveLength(0);
  vi.stubEnv('HALODESK_FACEBOOK_ENABLED','true');
  const reconnected=await loggedIn();expect(reconnected.owner.id).toBe(data.owner.id);expect(await getOwner()).not.toBeNull();
  expect((await deauthorize(request(raw))).status).toBe(200);expect(await getOwner()).not.toBeNull();
  expect((await fixture.sql`SELECT 1 FROM owner_facebook_connections WHERE owner_user_id=${data.owner.id}`)).toHaveLength(1);
 });
});

describe('Google OIDC owner sign-in and account linking',()=>{
 const clientId='123-halo.apps.googleusercontent.com';
 const callbackUrl='https://halodesk.test/api/auth/google/callback';
 let keys:Awaited<ReturnType<typeof generateKeyPair>>,jwk:Awaited<ReturnType<typeof exportJWK>>;
 beforeAll(async()=>{keys=await generateKeyPair('RS256');jwk={...await exportJWK(keys.publicKey),kid:'google-test-key',alg:'RS256'};});
 beforeEach(()=>{
  vi.stubEnv('HALODESK_GOOGLE_ENABLED','true');vi.stubEnv('GOOGLE_CLIENT_ID',clientId);
  vi.stubEnv('GOOGLE_CLIENT_SECRET','secret-for-mocked-google-only');vi.stubEnv('HALODESK_OWNER_BETA_EMAILS','beta@example.com,existing@example.com');
 });
 async function googleFlow(intent='login',viaProxy=false){
  const result=await startGoogle(new Request((viaProxy?'http://localhost:3000':'https://halodesk.test')+'/api/auth/google/start',{method:'POST',headers:{origin:'https://halodesk.test',...(viaProxy?{'sec-fetch-site':'same-origin'}:{})},body:new URLSearchParams({intent})}));
  expect(result.status).toBe(303);
  const url=new URL(result.headers.get('location')!);
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('scope')).toBe('openid email profile');
  expect(url.searchParams.get('redirect_uri')).toBe(callbackUrl);
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  expect(url.toString()).not.toContain('secret-for-mocked-google-only');
  expect(result.cookies.get(GOOGLE_FLOW_COOKIE)).toMatchObject({httpOnly:true,sameSite:'lax',maxAge:600});
  fixture.cookies.set(GOOGLE_FLOW_COOKIE,result.cookies.get(GOOGLE_FLOW_COOKIE)!.value);
  return url;
 }
 async function provider(auth:URL,email:string,subject:string,nonce=auth.searchParams.get('nonce'),options:{issuer?:string;audience?:string;expiry?:string;claims?:Record<string,unknown>;privateKey?:CryptoKey}={}){
  const idToken=await new SignJWT({email,email_verified:true,name:'Beta Owner',nonce,...options.claims})
   .setProtectedHeader({alg:'RS256',kid:'google-test-key'}).setIssuer(options.issuer??'https://accounts.google.com').setAudience(options.audience??clientId)
   .setIssuedAt().setExpirationTime(options.expiry??'5m').setSubject(subject).sign(options.privateKey??keys.privateKey);
  const googleFetch=vi.fn(async(input:URL|string,options?:RequestInit)=>{
   if(new URL(input).hostname==='www.googleapis.com')return meta({keys:[jwk]});
   expect(input).toBe('https://oauth2.googleapis.com/token');
   const verifier=(options!.body as URLSearchParams).get('code_verifier')!;
   expect(createHash('sha256').update(verifier).digest('base64url')).toBe(auth.searchParams.get('code_challenge'));
   return meta({id_token:idToken,access_token:'temporary-google-token'});
  });
  vi.stubGlobal('fetch',googleFetch);
  return googleFetch;
 }
 async function complete(auth:URL,viaProxy=false){
  const requestCallback=viaProxy?'http://localhost:3000/api/auth/google/callback':callbackUrl;
  const query=new URLSearchParams({state:auth.searchParams.get('state')!,code:'test-google-code'});
  const bridge=await bridgeGoogle(new Request(requestCallback+'?'+query));
  expect(bridge.status).toBe(200);
  const callback=(await bridge.text()).match(/name="callback" value="([A-Za-z0-9_-]+)"/)![1];
  return finishGoogle(new Request(requestCallback,{method:'POST',headers:{origin:'https://halodesk.test',...(viaProxy?{'sec-fetch-site':'same-origin'}:{})},body:new URLSearchParams({callback})}));
 }
 it('completes Google start, callback bridge and POST behind a rewritten adapter URL',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');
  const auth=await googleFlow('login',true);await provider(auth,'proxy-google@example.com','google-proxy-owner');
  const response=await complete(auth,true);
  expect(response.headers.get('location')).toBe(env.HALODESK_BASE_URL+'/owner/setup');
  expect(response.cookies.get(OWNER_COOKIE)).toBeDefined();
 });
 it('rejects Google start and callback POST from an alias or forged cross-site origin',async()=>{
  for(const origin of ['https://halodesk.netlify.app','https://attacker.test','']){
   const headers={origin,'sec-fetch-site':'same-origin','x-forwarded-host':'halodesk.test'};
   const started=await startGoogle(new Request('https://halodesk.netlify.app/api/auth/google/start',{method:'POST',headers,body:new URLSearchParams({intent:'login'})}));
   expect(started.status).toBe(403);expect(started.cookies.get(GOOGLE_FLOW_COOKIE)).toBeUndefined();
   expect((await started.json()).signInUrl).toBe(env.HALODESK_BASE_URL+'/owner/login');
   const finished=await finishGoogle(new Request('http://localhost:3000/api/auth/google/callback',{method:'POST',headers,body:new URLSearchParams({callback:'irrelevant'})}));
   expect(finished.status).toBe(403);expect(finished.cookies.get(OWNER_COOKIE)).toBeUndefined();
  }
  const crossed=await startGoogle(new Request('http://localhost:3000/api/auth/google/start',{method:'POST',headers:{origin:env.HALODESK_BASE_URL,'sec-fetch-site':'cross-site'},body:new URLSearchParams({intent:'login'})}));
  expect(crossed.status).toBe(403);expect(fixture.apiCalls).toHaveLength(0);
 });
 it('still requires the Google browser cookie after a rewritten callback bridge',async()=>{
  const auth=await googleFlow('login',true);
  const googleFetch=await provider(auth,'beta@example.com','unused-google-proxy-owner');
  fixture.cookies.delete(GOOGLE_FLOW_COOKIE);
  const response=await complete(auth,true);
  expect(response.headers.get('location')).toBe(env.HALODESK_BASE_URL+'/owner/login?google=expired');
  expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();expect(googleFetch).not.toHaveBeenCalled();
 });
 it('verifies the signed identity, issues a tenant-isolated owner session, and rejects state replay',async()=>{
  const auth=await googleFlow();
  await provider(auth,'beta@example.com','google-beta-owner');
  const response=await complete(auth);
  expect(response.headers.get('location')).toBe('https://halodesk.test/owner/setup');
  const token=response.cookies.get(OWNER_COOKIE);
  expect(token).toMatchObject({httpOnly:true,sameSite:'strict'});
  expect(response.headers.get('set-cookie')).not.toContain('temporary-google-token');
  fixture.cookies.set(OWNER_COOKIE,token!.value);
  const owner=(await getOwner())!;
  expect(owner.email).toBe('beta@example.com');
  expect(await fixture.sql`SELECT business_id FROM business_memberships WHERE owner_user_id=${owner.id}`).toHaveLength(0);
  fixture.cookies.delete(OWNER_COOKIE);
  expect((await complete(auth)).headers.get('location')).toContain('google=expired');
  const loginAgain=await googleFlow();
  await provider(loginAgain,'changed-contact@example.com','google-beta-owner');
  expect((await complete(loginAgain)).headers.get('location')).toBe('https://halodesk.test/owner');
 });
 it('rejects a wrong nonce or invite and never links an existing account by email',async()=>{
  for(const [email,nonce,status] of [['beta@example.com','wrong','unavailable'],['external@example.com','','invite'],['existing@example.com','','link_required']]){
   const auth=await googleFlow();
   await provider(auth,email,'unlinked-google-owner',nonce||auth.searchParams.get('nonce'));
   const response=await complete(auth);
   expect(response.headers.get('location')).toContain('google='+status);
   expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
  }
 });
 it('permits a verified new Google account when self-serve enrollment is enabled',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');
  const auth=await googleFlow();await provider(auth,'public-new@example.com','google-public-new');
  const response=await complete(auth);expect(response.headers.get('location')).toBe('https://halodesk.test/owner/setup');expect(response.cookies.get(OWNER_COOKIE)).toBeDefined();
  const [owner]=await fixture.sql`SELECT * FROM owner_users WHERE email='public-new@example.com'`;expect(owner.password_hash).toBeNull();expect(await fixture.sql`SELECT 1 FROM business_memberships WHERE owner_user_id=${owner.id}`).toHaveLength(0);
 });
 it('opens the current workspace for an already signed-in owner without starting another Google flow',async()=>{
  fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(localOwner));
  const response=await startGoogle(new Request('https://halodesk.test/api/auth/google/start',{method:'POST',headers:{origin:'https://halodesk.test'},body:new URLSearchParams({intent:'login'})}));
  expect(response.headers.get('location')).toBe('https://halodesk.test/owner');
  expect(response.cookies.get(GOOGLE_FLOW_COOKIE)).toBeUndefined();
 });
 it('requires the same current owner session before linking a Google identity',async()=>{
  fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(localOwner));
  const abandoned=await googleFlow('link');
  const googleFetch=await provider(abandoned,'existing@example.com','google-linked-owner');
  fixture.cookies.delete(OWNER_COOKIE);
  expect((await complete(abandoned)).headers.get('location')).toContain('google=conflict');
  expect(googleFetch).not.toHaveBeenCalled();
  fixture.cookies.set(OWNER_COOKIE,await makeOwnerToken(localOwner));
  const authorized=await googleFlow('link');
  await provider(authorized,'existing@example.com','google-linked-owner');
  const response=await complete(authorized);
  expect(response.headers.get('location')).toContain('/owner?google=linked');
  expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
  expect(await fixture.sql`SELECT owner_user_id FROM owner_oauth_identities WHERE provider='google' AND provider_subject='google-linked-owner'`)
   .toEqual([{owner_user_id:localOwner.id}]);
 });
 it('keeps simultaneous first Google sign-ins on one owner without matching by email',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');
  const email='parallel-'+randomUUID()+'@example.com',subject='parallel-'+randomUUID();
  const flow={verifier:'unused',nonce:'unused',owner_user_id:null,owner_token_version:null};
  const attempts=await Promise.all([resolveGoogleOwner({subject,email,name:'New owner'},flow),resolveGoogleOwner({subject,email,name:'New owner'},flow)]);
  expect(attempts[0].owner.id).toBe(attempts[1].owner.id);
  expect(attempts.filter(result=>result.created)).toHaveLength(1);
  expect(await fixture.sql`SELECT 1 FROM owner_users WHERE email=${email}`).toHaveLength(1);
  expect(await fixture.sql`SELECT 1 FROM owner_oauth_identities WHERE provider='google' AND provider_subject=${subject}`).toHaveLength(1);
 });
 it('does not restore revoked Google access through login but allows the same signed-in owner to relink',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');
  const subject='revoked-'+randomUUID();
  const [revokedOwner]=await fixture.sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change) VALUES(${'revoked-'+randomUUID()+'@example.com'},'Revoked owner',NULL,false) RETURNING *`;
  await fixture.sql`INSERT INTO owner_oauth_identities(owner_user_id,provider,provider_subject,revoked_at) VALUES(${revokedOwner.id},'google',${subject},now())`;
  try{
   await expect(resolveGoogleOwner({subject,email:revokedOwner.email,name:'Existing owner'}, {verifier:'unused',nonce:'unused',owner_user_id:null,owner_token_version:null})).rejects.toMatchObject({code:'GOOGLE_LINK_REQUIRED'});
   const result=await resolveGoogleOwner({subject,email:revokedOwner.email,name:'Existing owner'},{verifier:'unused',nonce:'unused',owner_user_id:revokedOwner.id,owner_token_version:revokedOwner.token_version});
   expect(result.owner.id).toBe(revokedOwner.id);
   expect((await fixture.sql`SELECT revoked_at FROM owner_oauth_identities WHERE provider='google' AND provider_subject=${subject}`)[0].revoked_at).toBeNull();
  }finally{await fixture.sql`DELETE FROM owner_oauth_identities WHERE provider='google' AND provider_subject=${subject}`;}
 });
 it('rejects expired, wrong-issuer, wrong-audience, wrong-signature and wrong-authorized-party Google identities',async()=>{
  const wrong=await generateKeyPair('RS256');
  for(const options of [{expiry:'-1m'},{issuer:'https://attacker.test'},{audience:'other.apps.googleusercontent.com'}, {privateKey:wrong.privateKey},{claims:{azp:'other.apps.googleusercontent.com'}}]){
   const auth=await googleFlow();await provider(auth,'beta@example.com','invalid-'+randomUUID(),auth.searchParams.get('nonce'),options);
   const response=await complete(auth);
   expect(response.headers.get('location')).toContain('google=unavailable');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
  }
 });
 it('requires a verified Google email for a new account even with self-serve signup enabled',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_SIGNUP_ENABLED','true');
  const auth=await googleFlow();await provider(auth,'unverified@example.com','unverified-'+randomUUID(),auth.searchParams.get('nonce'),{claims:{email_verified:false}});
  const response=await complete(auth);expect(response.headers.get('location')).toContain('google=email_required');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();
 });
 it('shows a canonical sign-in link for native browser origin errors without starting OAuth',async()=>{
  const response=await startGoogle(new Request('https://halodesk.netlify.app/api/auth/google/start',{method:'POST',headers:{origin:'https://halodesk.netlify.app',accept:'text/html'},body:new URLSearchParams({intent:'login'})}));
  expect(response.status).toBe(403);expect(response.headers.get('Content-Type')).toContain('text/html');
  expect(await response.text()).toContain('https://halodesk.test/owner/login');expect(response.cookies.get(GOOGLE_FLOW_COOKIE)).toBeUndefined();
 });
 it('returns a canceled consent to the HaloDesk login screen without exchanging an authorization code',async()=>{
  const auth=await googleFlow();const googleFetch=await provider(auth,'beta@example.com','unused-cancel');
  const params=new URLSearchParams({state:auth.searchParams.get('state')!,error:'access_denied'});
  const response=await finishGoogle(new Request(callbackUrl,{method:'POST',headers:{origin:'https://halodesk.test'},body:new URLSearchParams({callback:Buffer.from('?'+params).toString('base64url')})}));
  expect(response.headers.get('location')).toContain('google=denied');expect(response.cookies.get(OWNER_COOKIE)).toBeUndefined();expect(googleFetch).not.toHaveBeenCalled();
 });
 it('sends a provider configuration failure back to the login page instead of a raw callback JSON page',async()=>{
  vi.stubEnv('GOOGLE_CLIENT_SECRET','');
  const callback=await bridgeGoogle(new Request(callbackUrl+'?state=unused&code=must-not-expose'));
  expect(callback.status).toBe(303);expect(callback.headers.get('location')).toBe('https://halodesk.test/owner/login?google=setup');
  expect(callback.headers.get('location')).not.toContain('must-not-expose');expect(callback.headers.get('Referrer-Policy')).toBe('no-referrer');
  const start=await startGoogle(new Request('https://halodesk.test/api/auth/google/start',{method:'POST',headers:{origin:'https://halodesk.test',accept:'text/html'},body:new URLSearchParams({intent:'login'})}));
  expect(start.headers.get('location')).toBe('https://halodesk.test/owner/login?google=setup');
 });

});
