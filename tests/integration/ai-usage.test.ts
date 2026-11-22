import {beforeAll,afterAll,beforeEach,describe,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const fixture=vi.hoisted(()=>({sql:null as any,access:null as any}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql}));
vi.mock('@/lib/owner-auth',()=>({ownerBusiness:async(slug:string)=>fixture.access?.business.slug===slug?fixture.access:null,
 sameOrigin:(request:Request)=>request.headers.get('origin')===new URL(request.url).origin}));
import {reserveBusinessAIRequest} from '@/lib/ai-usage';
import {businessUsage} from '@/lib/usage';
import * as api from '@/app/api/owner/usage/route';
let pg:PGlite;
const patch=(values:unknown,origin='https://halodesk.test')=>new Request('https://halodesk.test/api/owner/usage',{method:'PATCH',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(values)});
beforeAll(async()=>{
 pg=new PGlite({extensions:{btree_gist,pgcrypto}});
 for(const name of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.9.36.sql'])await pg.exec(readFileSync('db/'+name,'utf8'));
 fixture.sql=async(strings:TemplateStringsArray,...values:any[])=>{
  const text=strings.reduce((s,part,i)=>s+part+(i<values.length?'$'+(i+1):''),'');return (await pg.query(text,values)).rows;
 };
});
afterAll(async()=>{await pg?.close();});
beforeEach(async()=>{
 const [owner]=await fixture.sql`INSERT INTO owner_users(display_name,email,password_hash,force_password_change) VALUES('Test owner',${randomUUID()+'@example.test'},'unused-test-hash',false) RETURNING *`;
 const [business]=await fixture.sql`INSERT INTO businesses(slug,name,timezone) VALUES(${'usage-'+randomUUID()},'Usage test','Asia/Manila') RETURNING *`;
 await fixture.sql`INSERT INTO business_memberships(owner_user_id,business_id,role) VALUES(${owner.id},${business.id},'owner')`;
 fixture.access={owner,business};
});
describe('workspace AI budget',()=>{
 it('reserves atomically across parallel tasks without overshooting or incrementing denied requests',async()=>{
  const b=fixture.access.business;
  await fixture.sql`INSERT INTO business_ai_limits(business_id,daily_limit,monthly_limit) VALUES(${b.id},3,100)`;
  const results=await Promise.allSettled(Array.from({length:12},()=>reserveBusinessAIRequest(b.id)));
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(3);
  expect(results.filter(r=>r.status==='rejected')).toHaveLength(9);
  expect((await businessUsage(b)).daily_requests).toBe(3);
 });
 it('enforces the month across days, isolates tenants, and preserves historic usage',async()=>{
  const b=fixture.access.business;
  await fixture.sql`INSERT INTO business_ai_limits(business_id,daily_limit,monthly_limit) VALUES(${b.id},150,3)`;
  await fixture.sql`INSERT INTO daily_usage(business_id,day,requests) VALUES(${b.id},date_trunc('month',now() AT TIME ZONE 'UTC')::date,3)`;
  await expect(reserveBusinessAIRequest(b.id)).rejects.toMatchObject({code:'AI_MONTHLY_LIMIT'});
  const [other]=await fixture.sql`INSERT INTO businesses(slug,name) VALUES(${'other-'+randomUUID()},'Other') RETURNING *`;
  await expect(reserveBusinessAIRequest(other.id)).resolves.toBeUndefined();
  expect((await businessUsage(b)).monthly_requests).toBe(3);
 });
 it('cannot reset requests by changing profile, time zone, caps, or rerunning the migration',async()=>{
  const b=fixture.access.business;
  await reserveBusinessAIRequest(b.id);
  await fixture.sql`UPDATE businesses SET timezone='Pacific/Honolulu',name='Replacement' WHERE id=${b.id}`;
  const response=await api.PATCH(patch({slug:b.slug,daily:5,monthly:20,revision:0}));
  expect(response.status).toBe(200);expect((await response.json()).daily_requests).toBe(1);
  await pg.exec(readFileSync('db/migrate-v0.9.36.sql','utf8'));
  expect(await businessUsage({...b,timezone:'Pacific/Honolulu'})).toMatchObject({daily_requests:1,monthly_requests:1,daily_limit:5,monthly_limit:20});
 });
 it('lets owners pause AI calls with zero and resume without clearing usage',async()=>{
  const b=fixture.access.business;
  await reserveBusinessAIRequest(b.id);
  expect((await api.PATCH(patch({slug:b.slug,daily:0,monthly:0,revision:0}))).status).toBe(200);
  await expect(reserveBusinessAIRequest(b.id)).rejects.toMatchObject({code:'AI_DAILY_LIMIT'});
  expect((await api.PATCH(patch({slug:b.slug,daily:3,monthly:10,revision:1}))).status).toBe(200);
  await reserveBusinessAIRequest(b.id);expect((await businessUsage(b)).daily_requests).toBe(2);
 });
 it('rejects cross-origin, foreign workspace, stale edits, fractions and caps above platform safeguards',async()=>{
  const b=fixture.access.business,values={slug:b.slug,daily:100,monthly:2000,revision:0};
  expect((await api.PATCH(patch(values,'https://evil.test'))).status).toBe(403);
  expect((await api.PATCH(patch({...values,slug:'another-business'}))).status).toBe(403);
  for(const change of [{daily:151},{monthly:4651},{daily:-1},{daily:1.5},{monthly:'20'},{revision:-1}]){
   expect((await api.PATCH(patch({...values,...change}))).status).toBe(400);
  }
  expect((await api.PATCH(patch(values))).status).toBe(200);
  expect((await api.PATCH(patch({...values,daily:2}))).status).toBe(409);
  expect((await businessUsage(b)).daily_limit).toBe(100);
  await fixture.sql`UPDATE business_memberships SET active=false WHERE business_id=${b.id}`;
  expect((await api.PATCH(patch({...values,revision:1}))).status).toBe(409);
 });
 it('preserves the existing plan conversation allowance alongside request caps',async()=>{
  const b=fixture.access.business;
  await fixture.sql`INSERT INTO business_entitlements(business_id,plan,status) VALUES(${b.id},'growth','active')`;
  await reserveBusinessAIRequest(b.id);
  const response=await api.GET(new Request('https://halodesk.test/api/owner/usage?slug='+b.slug));
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toMatchObject({plan:'growth',limit:1200,daily_requests:1,platform_caps:{daily:150,monthly:4650}});
 });
});
