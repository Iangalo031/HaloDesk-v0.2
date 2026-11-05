import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const calls=vi.hoisted(()=>({db:vi.fn(()=>{throw Error('Unexpected database access');}),fetch:vi.fn(()=>{throw Error('Unexpected website request');})}));
vi.mock('@/lib/db',()=>({db:calls.db}));
vi.mock('@/lib/website-extract',()=>({extractWebsite:calls.fetch}));
import {previewConfiguration} from '@/lib/preview-config';
import {POST} from '@/app/api/preview/route';
const complete={HALODESK_PUBLIC_PREVIEW_ENABLED:'true',DATABASE_URL:'test-not-a-real-connection',OPENAI_API_KEY:'test-not-a-real-key',ADMIN_SESSION_SECRET:'test-only-session-secret-longer-than-32-characters'};
function request(url:string,extra:Record<string,unknown>={}){return new Request('https://halodesk.test/api/preview',{method:'POST',headers:{origin:'https://halodesk.test','content-type':'application/json'},body:JSON.stringify({url,consent:true,...extra})});}
beforeEach(()=>{for(const [key,value] of Object.entries(complete))vi.stubEnv(key,value);vi.clearAllMocks();});
afterEach(()=>vi.unstubAllEnvs());
describe('live preview configuration and source errors',()=>{
 it('reports missing setting names without returning their values',()=>{
  expect(previewConfiguration({})).toEqual({enabled:false,ownerEnabled:false,guestWebsiteEnabled:false,missing:['OPENAI_API_KEY','DATABASE_URL','ADMIN_SESSION_SECRET'],ready:false});
  expect(previewConfiguration(complete)).toEqual({enabled:true,ownerEnabled:false,guestWebsiteEnabled:false,missing:[],ready:true});
  expect(previewConfiguration({...complete,HALODESK_PUBLIC_PREVIEW_ENABLED:'false',HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED:'true'}).ready).toBe(true);
  expect(previewConfiguration({...complete,ADMIN_SESSION_SECRET:'short'}).missing).toEqual(['ADMIN_SESSION_SECRET']);
 });
 it('explains the separate Facebook limitation even when the preview is disabled',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  for(const url of ['https://www.facebook.com/MakeYourSelpUP','m.facebook.com/Page','https://fb.me/Page','https://facebook.com./Page']){
   const response=await POST(request(url));const data=await response.json();
   expect(response.status).toBe(422);expect(data.code).toBe(url.includes('com./')?'WEBSITE_UNAVAILABLE':'FACEBOOK_CONNECTION_REQUIRED');
   if(data.code==='FACEBOOK_CONNECTION_REQUIRED'){expect(data.error).toContain('authorized Meta');expect(data.error).toContain('screenshots');}
  }
  expect(calls.db).not.toHaveBeenCalled();expect(calls.fetch).not.toHaveBeenCalled();
 });
 it('distinguishes disabled analysis from incomplete credentials without accessing providers',async()=>{
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  const disabled=await POST(request('studio-one.com'));expect(disabled.status).toBe(503);expect((await disabled.json()).code).toBe('PREVIEW_DISABLED');
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','true');vi.stubEnv('OPENAI_API_KEY','');
  const missing=await POST(request('studio-one.com'));const data=await missing.json();expect(missing.status).toBe(503);expect(data.code).toBe('PREVIEW_NOT_CONFIGURED');
  expect(JSON.stringify(data)).not.toContain('DATABASE_URL');expect(JSON.stringify(data)).not.toContain(complete.ADMIN_SESSION_SECRET);
  expect(calls.db).not.toHaveBeenCalled();expect(calls.fetch).not.toHaveBeenCalled();
 });
 it('recognizes a same-origin browser on the configured domain behind a proxy and rejects forged origins',async()=>{
  vi.stubEnv('HALODESK_BASE_URL','https://halodesk-ai.netlify.app');
  vi.stubEnv('HALODESK_PUBLIC_PREVIEW_ENABLED','false');
  vi.stubEnv('HALODESK_OWNER_PREVIEW_ENABLED','true');
  const submit=(origin:string,site?:string)=>POST(new Request('http://localhost:8888/api/preview',{
   method:'POST',headers:{origin,'content-type':'application/json','x-forwarded-host':'halodesk-ai.netlify.app',...(site?{'sec-fetch-site':site}:{})},
   body:JSON.stringify({url:'https://jocollection.com',consent:true}),
  }));
  const ownerRequired=await submit('https://halodesk-ai.netlify.app','same-origin');
  expect(ownerRequired.status).toBe(401);
  expect((await ownerRequired.json()).code).toBe('PREVIEW_OWNER_REQUIRED');
  for(const [origin,site] of [['https://halodesk-ai.netlify.app','cross-site'],['https://halodesk-ai.netlify.app','same-site'],['https://halodesk-ai.netlify.app',undefined],['https://other.netlify.app','same-origin'],['null','same-origin']]){
   const blocked=await submit(origin!,site);expect(blocked.status).toBe(403);expect((await blocked.json()).code).toBe('INVALID_ORIGIN');
  }
  expect(calls.db).not.toHaveBeenCalled();expect(calls.fetch).not.toHaveBeenCalled();
 });
 it('rejects an incomplete security secret before database writes or AI analysis',async()=>{
  vi.stubEnv('ADMIN_SESSION_SECRET','too-short');const response=await POST(request('studio-one.com'));expect(response.status).toBe(503);
  expect((await response.json()).code).toBe('PREVIEW_NOT_CONFIGURED');expect(calls.db).not.toHaveBeenCalled();
 });
 it('still validates origin, consent, byte limits, and unsafe URLs before setup or network activity',async()=>{
  const foreign=new Request('https://halodesk.test/api/preview',{method:'POST',headers:{origin:'https://foreign.test','content-type':'application/json'},body:'{}'});
  expect((await POST(foreign)).status).toBe(403);
  expect((await POST(request('studio-one.com',{consent:false}))).status).toBe(400);
  expect((await POST(request('http://127.0.0.1'))).status).toBe(422);
  expect((await POST(request('studio-one.com',{padding:'x'.repeat(8001)}))).status).toBe(413);
  expect(calls.db).not.toHaveBeenCalled();expect(calls.fetch).not.toHaveBeenCalled();
 });
 it('diagnoses the local env file with no credential values or automatic network requests',()=>{
  const folder=mkdtempSync(join(tmpdir(),'halodesk-preview-check-'));
  const env:NodeJS.ProcessEnv={...process.env,NODE_ENV:'development'};for(const key of Object.keys(complete))delete env[key];
  const secret='test-diagnostic-secret-never-print-this-value-12345',key='test-diagnostic-api-never-print',db='postgresql://test-only:secret@no-network.invalid/test';
  writeFileSync(join(folder,'.env.local'),`HALODESK_PUBLIC_PREVIEW_ENABLED=true\nDATABASE_URL=${db}\nOPENAI_API_KEY=${key}\nADMIN_SESSION_SECRET=${secret}\n`);
  try{
   const result=spawnSync(process.execPath,['--experimental-strip-types',resolve('scripts/diagnose-preview.mjs')],{cwd:folder,env,encoding:'utf8'});
   expect(result.status).toBe(0);expect(result.stdout).toContain('SETTINGS PRESENT');expect(result.stdout).toContain('Database connection/schema: NOT CHECKED');
   for(const value of [secret,key,db])expect(result.stdout+result.stderr).not.toContain(value);
  }finally{rmSync(folder,{recursive:true,force:true});}
 });
});
