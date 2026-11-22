import {beforeAll,afterAll,beforeEach,describe,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import type {PreviewProduct} from '@/lib/preview-catalog';

const fixture=vi.hoisted(()=>({sql:null as any,api:vi.fn(),image:vi.fn()}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql}));
vi.mock('@/lib/catalog-color-image',()=>({readColorImage:(...args:unknown[])=>fixture.image(...args)}));
vi.mock('openai',()=>({default:class {responses={create:(...args:unknown[])=>fixture.api(...args)};}}));

import {syncCatalogColors} from '@/lib/catalog-color-sync';
import {readSyncedBusinessData} from '@/lib/business-sync';

let pg:PGlite,business:string,other:string;
type Job={id:string;business_id:string};
const token=randomUUID();
const photo='https://shop.example.org/photos/variant.png';
const source={url:'https://shop.example.org/products/studio',checkedAt:'2026-11-08T00:00:00Z'};
function product(label='Moon Mist',name='Studio Set'):PreviewProduct {
  return {name,url:source.url,category:'Clothing',description:'Studio activewear.',photo:{url:photo,source},
    details:{source,sizes:['S','M'],colors:[label]}};
}
async function job(owner=business):Promise<Job> {
  return (await fixture.sql`INSERT INTO business_sync_runs(business_id,source,website_url,status,worker_token)
    VALUES(${owner},'website','https://shop.example.org/','running',${token}) RETURNING id,business_id`)[0];
}
async function add(run:Job,item:PreviewProduct,key='studio') {
  await fixture.sql`INSERT INTO business_sync_products(business_id,run_id,product_key,name_key,confidence,product)
    VALUES(${run.business_id},${run.id},${key},${item.name.toLowerCase()},3,${JSON.stringify(item)}::jsonb)`;
  await fixture.sql`UPDATE business_sync_runs SET product_count=product_count+1 WHERE id=${run.id}`;
}
async function finish(run:Job) {
  for(let i=0;i<10;i++)if(await syncCatalogColors(run,token,AbortSignal.timeout(10_000)))return;
  throw new Error('Color phase did not finish');
}
async function saved(run:Job,key='studio') {
  return (await fixture.sql`SELECT product FROM business_sync_products WHERE business_id=${run.business_id} AND run_id=${run.id} AND product_key=${key}`)[0].product as PreviewProduct;
}
async function next(run:Job) {
  await fixture.sql`UPDATE business_sync_runs SET status='published' WHERE id=${run.id}`;
  return job(run.business_id);
}
beforeAll(async()=>{
  pg=new PGlite({extensions:{btree_gist,pgcrypto}});
  for(const file of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql','migrate-v0.7.sql','migrate-v0.8.4.sql','migrate-v0.9.4.sql','migrate-v0.9.5.sql','migrate-v0.9.11.sql','migrate-v0.9.13.sql','migrate-v0.9.14.sql','migrate-v0.9.36.sql'])await pg.exec(readFileSync('db/'+file,'utf8'));
  const query=(strings:TemplateStringsArray,...values:unknown[])=>{
    const text=strings.reduce((s,p,i)=>s+(i?'$'+i:'')+p,'');
    return {text,values,then:(resolve:any,reject:any)=>pg.query(text,values).then(r=>r.rows).then(resolve,reject),
      catch:(reject:any)=>pg.query(text,values).then(r=>r.rows).catch(reject)};
  };
  fixture.sql=Object.assign(query,{transaction:(queries:any[])=>pg.transaction(async tx=>{
    const out=[];for(const q of queries)out.push((await tx.query(q.text,q.values)).rows);return out;
  })});
  business=(await fixture.sql`INSERT INTO businesses(slug,name,category) VALUES('color-shop','Color Shop','Retail') RETURNING id`)[0].id;
  other=(await fixture.sql`INSERT INTO businesses(slug,name,category) VALUES('other-color-shop','Other Color Shop','Retail') RETURNING id`)[0].id;
  const owner=(await fixture.sql`INSERT INTO owner_users(email,display_name,password_hash) VALUES('colors@example.org','Owner','test-only') RETURNING id`)[0].id;
  await fixture.sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner},${business}),(${owner},${other})`;
});
afterAll(async()=>{await pg?.close();});
beforeEach(async()=>{
  await pg.exec('DELETE FROM business_sync_runs; DELETE FROM business_catalog_color_cache; DELETE FROM business_catalog_color_usage;');
  vi.stubEnv('HALODESK_BUSINESS_SYNC_ENABLED','true');vi.stubEnv('HALODESK_COLOR_VISION_ENABLED','true');vi.stubEnv('OPENAI_API_KEY','test-only');
  vi.stubEnv('OPENAI_IMPORT_VISION_MODEL','gpt-4.1-mini');
  fixture.api.mockReset();fixture.image.mockReset();
  fixture.image.mockResolvedValue({hash:'a'.repeat(64),dataUrl:'data:image/jpeg;base64,dGVzdA=='});
  fixture.api.mockResolvedValue({status:'completed',output_text:JSON.stringify({status:'clear',families:['white']})});
});

describe('bounded selective color sync',()=>{
 it('stops starting new image checks after ten MB of successfully processed source image payloads',async()=>{
  fixture.image.mockResolvedValue({hash:'a'.repeat(64),bytes:2_500_000,dataUrl:'data:image/jpeg;base64,dGVzdA=='});
  const run=await job();for(let i=0;i<8;i++)await add(run,{...product('Moon Mist','Garment '+i),photo:{url:photo+'?item='+i,source}},'meter-'+i);
  await finish(run);
  expect(fixture.image).toHaveBeenCalledTimes(4);
  const [usage]=await fixture.sql`SELECT color_image_bytes,color_fetches FROM business_sync_runs WHERE id=${run.id}`;
  expect(Number(usage.color_image_bytes)).toBe(10_000_000);expect(usage.color_fetches).toBe(4);
  expect((await saved(run,'meter-7')).catalogColors?.entries[0]).toMatchObject({basis:'unknown',reason:'budget'});
 });
 it('skips photo fetching and the AI for names resolved from text',async()=>{
  const run=await job();const item=product('Midnight Onyx');item.details!.colors.push('Blush Pink','Champagne Beige','Ivory');
  await add(run,item);await finish(run);
  expect(fixture.image).not.toHaveBeenCalled();expect(fixture.api).not.toHaveBeenCalled();
  expect((await saved(run)).catalogColors?.entries.map(entry=>entry.families)).toEqual([['black'],['pink'],['beige'],['off_white']]);
 });
 it('analyzes only an ambiguous paired photo and saves an estimate without creating stock claims',async()=>{
  const run=await job();await add(run,product());await finish(run);
  expect(fixture.image).toHaveBeenCalledTimes(1);expect(fixture.api).toHaveBeenCalledTimes(1);
  expect(fixture.api.mock.calls[0][0]).toMatchObject({store:false,model:'gpt-4.1-mini',max_output_tokens:180});
  const item=await saved(run);expect(item.catalogColors?.entries[0]).toMatchObject({label:'Moon Mist',families:['white'],basis:'photo',imageHash:'a'.repeat(64)});
  expect(item.variants).toBeUndefined();
  expect((await fixture.sql`SELECT color_requests,colors_checked FROM business_sync_runs WHERE id=${run.id}`)[0]).toMatchObject({color_requests:1,colors_checked:1});
 });
 it('reuses unchanged image content, invalidates changed content, and keeps business caches separate',async()=>{
  let run=await job();await add(run,product());await finish(run);
  run=await next(run);await add(run,product());await finish(run);
  expect(fixture.api).toHaveBeenCalledTimes(1);
  expect(fixture.image).toHaveBeenCalledTimes(1);
  expect((await fixture.sql`SELECT color_cache_hits FROM business_sync_runs WHERE id=${run.id}`)[0].color_cache_hits).toBe(1);
  await fixture.sql`UPDATE business_catalog_color_cache SET result=result || jsonb_build_object('verified_at',now()-interval '8 days')
    WHERE business_id=${business}`;
  fixture.image.mockResolvedValue({hash:'b'.repeat(64),dataUrl:'data:image/jpeg;base64,dGVzdA=='});
  run=await next(run);await add(run,product());await finish(run);expect(fixture.api).toHaveBeenCalledTimes(2);
  const foreign=await job(other);await add(foreign,product());await finish(foreign);expect(fixture.api).toHaveBeenCalledTimes(3);
 });
 it('does not reuse a result after the target label or product context changes',async()=>{
  let run=await job();await add(run,product());await finish(run);
  run=await next(run);await add(run,product('Moon Dew'));await finish(run);expect(fixture.api).toHaveBeenCalledTimes(2);
  run=await next(run);await add(run,{...product('Moon Dew'),description:'A different garment.'});await finish(run);
  expect(fixture.api).toHaveBeenCalledTimes(3);
 });
 it('reuses identical content behind a new image URL without reanalyzing it',async()=>{
  let run=await job();await add(run,product());await finish(run);
  run=await next(run);await add(run,{...product(),photo:{url:photo+'?v=next',source}});await finish(run);
  expect(fixture.api).toHaveBeenCalledTimes(1);
  expect((await saved(run)).catalogColors?.entries[0].imageUrl).toBe(photo+'?v=next');
 });
 it('keeps an unclear result unsearchable and reuses it instead of repeatedly billing the same photo',async()=>{
  fixture.api.mockResolvedValue({status:'completed',output_text:JSON.stringify({status:'unclear',families:[]})});
  let run=await job();await add(run,product());await finish(run);
  expect((await saved(run)).catalogColors).toMatchObject({search:'',entries:[{basis:'unknown',reason:'unclear',families:[]}]});
  run=await next(run);await add(run,product());await finish(run);expect(fixture.api).toHaveBeenCalledTimes(1);
 });
 it('does not analyze a shared main photo for several unrelated color labels',async()=>{
  const run=await job();const item=product();item.details!.colors.push('Ember');await add(run,item);await finish(run);
  expect(fixture.image).not.toHaveBeenCalled();expect(fixture.api).not.toHaveBeenCalled();
  expect((await saved(run)).catalogColors?.entries.every(entry=>entry.reason==='no_variant_photo')).toBe(true);
 });
 it('enforces the run cap while completing the scan and leaving remaining colors unconfirmed',async()=>{
  const run=await job();for(let i=0;i<15;i++)await add(run,product('Moon Mist','Garment '+i),'item-'+String(i).padStart(2,'0'));
  await finish(run);expect(fixture.api).toHaveBeenCalledTimes(12);
  expect((await saved(run,'item-14')).catalogColors?.entries[0]).toMatchObject({basis:'unknown',reason:'budget'});
  const daily=await fixture.sql`SELECT requests FROM business_catalog_color_usage WHERE business_id=${business}`;
  expect(daily[0].requests).toBe(12);
 });
 it('keeps the daily cap after old runs are deleted, rejects a stale worker, and scopes the budget per business',async()=>{
  let reserved=0;
  for(let round=0;round<4;round++){
    const run=await job();
    expect((await fixture.sql`SELECT halodesk_color_reserve(${business},${run.id},${randomUUID()},'vision') AS ok`)[0].ok).toBe(false);
    for(let i=0;i<13;i++)reserved+=Number((await fixture.sql`SELECT halodesk_color_reserve(${business},${run.id},${token},'vision') AS ok`)[0].ok);
    await fixture.sql`DELETE FROM business_sync_runs WHERE id=${run.id}`;
  }
  expect(reserved).toBe(40);
  const run=await job();expect((await fixture.sql`SELECT halodesk_color_reserve(${business},${run.id},${token},'vision') AS ok`)[0].ok).toBe(false);
  const foreign=await job(other);expect((await fixture.sql`SELECT halodesk_color_reserve(${other},${foreign.id},${token},'vision') AS ok`)[0].ok).toBe(true);
 });
 it('records unavailable analysis without breaking other products or sending a failed image to the AI',async()=>{
  fixture.image.mockRejectedValue(new Error('private internal network detail'));
  const run=await job();await add(run,product());await add(run,product('Black','Known Set'),'known');await finish(run);
  expect(fixture.api).not.toHaveBeenCalled();expect((await saved(run)).catalogColors?.entries[0]).toMatchObject({reason:'unavailable'});
  expect((await saved(run,'known')).catalogColors?.entries[0].basis).toBe('label');
  expect(JSON.stringify(await saved(run))).not.toContain('private internal');
 });
 it('briefly caches failed images so they do not repeatedly block other work',async()=>{
  fixture.image.mockRejectedValueOnce(new Error('unavailable'));
  let run=await job();await add(run,product());await finish(run);expect(fixture.image).toHaveBeenCalledTimes(1);
  run=await next(run);await add(run,product());await finish(run);expect(fixture.image).toHaveBeenCalledTimes(1);
  await fixture.sql`UPDATE business_catalog_color_cache SET checked_at=now()-interval '2 hours' WHERE business_id=${business}`;
  run=await next(run);await add(run,product());await finish(run);expect(fixture.image).toHaveBeenCalledTimes(2);
  expect(fixture.api).toHaveBeenCalledTimes(1);
 });
 it('rejects malformed model output and enforces the per-product image limit',async()=>{
  fixture.api.mockResolvedValue({status:'completed',output_text:JSON.stringify({status:'clear',families:['invented-color']})});
  const run=await job(),item=product();item.details!.colors.push('Ember','Moon Dew');
  item.colorPhotos=item.details!.colors.map((label,i)=>({label,photo:{url:photo+'?option='+i},source}));
  await add(run,item);await finish(run);expect(fixture.api).toHaveBeenCalledTimes(2);
  expect((await saved(run)).catalogColors?.entries).toMatchObject([
    {basis:'unknown',reason:'unavailable'},{basis:'unknown',reason:'unavailable'},{basis:'unknown',reason:'budget'},
  ]);
 });
 it('lets later scans fill remaining variant colors without billing unchanged earlier estimates',async()=>{
  let run=await job();const item=product();item.details!.colors.push('Ember','Moon Dew');
  item.colorPhotos=item.details!.colors.map((label,i)=>({label,photo:{url:photo+'?option='+i},source}));
  await add(run,item);await finish(run);expect(fixture.api).toHaveBeenCalledTimes(2);
  run=await next(run);await add(run,item);await finish(run);expect(fixture.api).toHaveBeenCalledTimes(3);
  expect((await saved(run)).catalogColors?.entries.every(entry=>entry.basis==='photo')).toBe(true);
 });
 it('leaves an interrupted product pending and resumes it under a fresh signal',async()=>{
  const run=await job();await add(run,product());
  const controller=new AbortController();controller.abort();
  expect(await syncCatalogColors(run,token,controller.signal)).toBe(false);
  expect((await saved(run)).catalogColors).toBeUndefined();expect(fixture.api).not.toHaveBeenCalled();
  await finish(run);expect((await saved(run)).catalogColors?.entries[0].basis).toBe('photo');
 });
 it('can disable paid photo analysis while retaining text-based matching',async()=>{
  vi.stubEnv('HALODESK_COLOR_VISION_ENABLED','false');
  const run=await job();await add(run,product());await finish(run);
  expect(fixture.api).not.toHaveBeenCalled();expect(fixture.image).not.toHaveBeenCalled();
  expect((await saved(run)).catalogColors?.entries[0].reason).toBe('disabled');
 });
 it('retrieves a visual white match outside the ordinary text shortlist and distinguishes off-white',async()=>{
  const run=await job();
  for(let i=0;i<18;i++)await add(run,product('Black','Other '+i),'other-'+i);
  await add(run,product('Moon Mist','Hidden White Set'),'hidden-white');
  await add(run,product('Ivory','Ivory Set'),'ivory');await finish(run);
  await fixture.sql`UPDATE business_sync_runs SET status='published',catalog_live=true,published_at=now() WHERE id=${run.id}`;
  const result=await readSyncedBusinessData(business,'may puti ba kayong damit?',[]);
  expect(result?.products[0].name).toBe('Hidden White Set');
  expect(result?.catalog).toMatchObject({product_count:20,color_indexed:true,color_match_count:1,unknown_color_products:0});
  expect((await readSyncedBusinessData(other,'may puti ba?',[]))?.products).toEqual([]);
 });
 it('does not treat an old or mixed unindexed catalog as complete color coverage',async()=>{
  const run=await job();await add(run,product('Black'));await finish(run);
  await add(run,product('White','Legacy Set'),'legacy-unindexed');
  await fixture.sql`UPDATE business_sync_runs SET status='published',catalog_live=true,published_at=now() WHERE id=${run.id}`;
  expect((await readSyncedBusinessData(business,'white',[]))?.catalog).toMatchObject({color_indexed:false,color_match_count:null});
 });
});
