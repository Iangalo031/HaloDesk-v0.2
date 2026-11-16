import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import type {SyncState} from '@/lib/business-sync-model';
import type {ImportDraft} from '@/lib/import-draft';

const fixture=vi.hoisted(()=>({
  sql:null as any, cookie:'', input:null as any,
  pages:new Map<string,{status?:number;body?:string|Buffer;location?:string;type?:string}>(), calls:[] as string[],
  vision:[] as any[],
  bookingInputs:[] as string[],
  bookingServices:[] as ImportDraft['services'],
  bookingUnavailable:false,
  request:null as any,
}));
vi.mock('@/lib/db',()=>({
  db:()=>fixture.sql,
  findBusiness:async(slug:string)=>(await fixture.sql`SELECT * FROM businesses WHERE slug=${slug} AND active=true`)[0]??null,
  getServices:async()=>[],
}));
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>
  name==='halodesk_owner_session'&&fixture.cookie?{value:fixture.cookie}:undefined})}));
vi.mock('node:dns/promises',()=>({lookup:async()=>[{family:4,address:'8.8.8.8'}]}));
vi.mock('node:http',()=>({default:{request:(...args:any[])=>fixture.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:any[])=>fixture.request(...args)}}));
vi.mock('openai',()=>({default:class {
  responses={create:async(input:any)=>{
    if(input.text?.format?.name==='catalog_color_estimate') {
      fixture.vision.push(input);
      return {status:'completed',output:[],output_text:JSON.stringify({status:'clear',families:['white']})};
    }
    if(input.text?.format?.name==='service_suggestions'){
      fixture.bookingInputs.push(input.input);
      if(fixture.bookingUnavailable)throw new Error('Simulated service analyzer failure');
      return {status:'completed',output:[],output_text:JSON.stringify({services:fixture.bookingServices})};
    }
    fixture.input=JSON.parse(input.input[1].content);
    const product=fixture.input.evidence.find((entry:any)=>entry.label==='Moonlight Bodysuit');
    return {status:'completed',output:[],output_text:JSON.stringify({
      parts:[{text:'Heto ang Moonlight Bodysuit.',kind:'supported',evidence_ids:[product.id]}],product_ids:[product.id],
    })};
  }};
}}));

import * as ownerSync from '@/app/api/owner/business-sync/route';
import {POST as chat} from '@/app/api/chat/route';
import {makeOwnerToken} from '@/lib/owner-auth';
import {readPublishedBookingDrafts,readSyncedBusinessData} from '@/lib/business-sync';
import {runBusinessSync} from '@/lib/business-sync-worker';
import {GET as productPhotos} from '@/app/api/public/business/[slug]/photos/route';
import syncFunction from '../../netlify/functions/business-sync';
import {readBrainSummary,readBrainCatalog} from '@/lib/business-brain';
import {GET as ownerCatalog} from '@/app/api/owner/catalog/route';
import {conversationGalleries} from '@/lib/conversation-answer';
import {messengerPhotoTemplate,messengerSamples} from '@/lib/messenger-replies';
import {storeMessageMedia} from '@/lib/product-media';

const host='https://studio-one.com', productUrl=host+'/products/legacy-code';
const productPhoto=host+'/media/moonlight.jpg';
const app='https://halodesk.test';
let pg:PGlite, businessId:string, otherId:string, token:string;

function request(method='GET', body?:unknown, {slug='sync-store',origin=app}:{slug?:string;origin?:string}={}) {
  const multipart=body instanceof FormData;
  return new Request(`${app}/api/owner/business-sync?slug=${slug}`,{
    method,headers:{origin,...(body&&!multipart?{'Content-Type':'application/json'}:{})},
    ...(body?{body:multipart?body:JSON.stringify(body)}:{}),
  });
}
async function state() {
  const result=await ownerSync.GET(request());
  const data=await result.json();
  expect(result.status,JSON.stringify(data)).toBe(200);
  return data as SyncState;
}
async function action(action:string, fields:Record<string,unknown>={}, status=200) {
  const result=await ownerSync.POST(request('POST',{action,...fields}));
  const data=await result.json();
  expect(result.status,JSON.stringify(data)).toBe(status);
  return data as SyncState;
}
function item(name:string,price=900) {
  return `<main><h1>${name}</h1><p>Studio activewear for everyday training.</p></main>
    <script type="application/ld+json">${JSON.stringify({
      '@type':'ProductGroup',name,description:'Sculpting one-piece studio wear.',
      hasVariant:[{'@type':'Product',size:'M',color:'Black',offers:{'@type':'Offer',price,priceCurrency:'PHP',availability:'https://schema.org/InStock'}}],
    })}</script>`;
}
function seedCatalog() {
  fixture.pages.set('/robots.txt',{body:`User-agent: *\nAllow: /\nSitemap: ${host}/catalog-index.xml`});
  fixture.pages.set('/',{body:'<main><h1>Studio One Activewear</h1><p>We sell training clothes for studio sessions and everyday wear.</p><a href="/collections/training">Shop training wear</a><a href="/contact">Contact</a></main>'});
  fixture.pages.set('/contact',{body:'<title>Contact Studio One</title><main>Email sales@studio-one.com for product help and store details.</main>'});
  fixture.pages.set('/catalog-index.xml',{body:`<sitemapindex><sitemap><loc>${host}/product-sitemap.xml</loc></sitemap></sitemapindex>`});
  fixture.pages.set('/product-sitemap.xml',{body:`<urlset><url><loc>${host}/products/catalog-sitemap-item</loc></url>
    <url><loc>https://other-shop.com/products/foreign-item</loc></url></urlset>`});
  fixture.pages.set('/products/catalog-sitemap-item',{body:item('Sitemap Top')});
  const listings=Array.from({length:7},(_,index)=> {
    fixture.pages.set('/products/training-'+index,{body:item('Training Set '+index)});
    return `<a href="/products/training-${index}"><h3>Training Set ${index}</h3></a>`;
  }).join('');
  fixture.pages.set('/collections/training',{body:`<head><link rel="next" href="?page=2"></head><main>${listings}</main>`});
  fixture.pages.set('/collections/training?page=2',{body:`<main><article class="product-card">
    <a href="/products/legacy-code"><img src="/media/moonlight.jpg" alt="Moonlight Bodysuit in Black"></a>
    <h3><a href="/products/legacy-code">Moonlight Bodysuit</a></h3><p>One-piece studio wear.</p></article></main>`});
  fixture.pages.set('/products/legacy-code',{body:item('Moonlight Bodysuit')});
}
async function firstPublished() {
  await action('configure',{url:host,frequency:'weekly'});
  await action('start',{},202);
  await runBusinessSync();
  const pending=await state();
  expect(pending.run?.status,JSON.stringify(pending.run)).toBe('review');
  return action('publish',{run_id:pending.run?.id,confirmed:true});
}

beforeAll(async()=>{
  process.env.HALODESK_BUSINESS_SYNC_ENABLED='true';
  process.env.HALODESK_COLOR_VISION_ENABLED='true';
  process.env.DATABASE_URL='local-test-only';
  process.env.ADMIN_SESSION_SECRET='business-sync-test-secret-for-local-database';
  process.env.OPENAI_API_KEY='test-only';
  process.env.REMINDER_CRON_SECRET='test-background-worker-secret-for-sync-only';
  pg=new PGlite({extensions:{btree_gist,pgcrypto}});
  for(const name of ['schema.sql','migrate-v0.3.sql','migrate-v0.4.sql','migrate-v0.4.2.sql','migrate-v0.5.sql','migrate-v0.6.sql','migrate-v0.7.sql','migrate-v0.8.4.sql','migrate-v0.9.4.sql','migrate-v0.9.5.sql','migrate-v0.9.11.sql','migrate-v0.9.13.sql','migrate-v0.9.14.sql','migrate-v0.9.25.sql','migrate-v0.9.27.sql','migrate-v0.9.28.sql','migrate-v0.9.33.sql']) {
    await pg.exec(readFileSync('db/'+name,'utf8'));
  }
  const query=(strings:TemplateStringsArray,...values:any[])=>{
    const text=strings.reduce((all,part,index)=>all+part+(index<values.length?'$'+(index+1):''),'');
    return {text,values,
      catch:(reject:any)=>pg.query(text,values).then(result=>result.rows).catch(reject),
      then:(resolve:any,reject:any)=>pg.query(text,values).then(result=>result.rows).then(resolve,reject)};
  };
  fixture.sql=Object.assign(query,{transaction:(queries:any[])=>pg.transaction(async tx=>{
    const results=[];
    for(const entry of queries)results.push((await tx.query(entry.text,entry.values)).rows);
    return results;
  })});
  const sql=fixture.sql;
  businessId=(await sql`INSERT INTO businesses(slug,name,category,timezone) VALUES('sync-store','Studio One','Retail','Asia/Manila') RETURNING id`)[0].id;
  otherId=(await sql`INSERT INTO businesses(slug,name,category) VALUES('other-store','Other Store','Retail') RETURNING id`)[0].id;
  const [owner]=await sql`INSERT INTO owner_users(email,display_name,password_hash,force_password_change)
    VALUES('sync-owner@example.org','Sync Owner','test-only',false) RETURNING id,token_version`;
  await sql`INSERT INTO business_memberships(owner_user_id,business_id) VALUES(${owner.id},${businessId})`;
  token=await makeOwnerToken(owner);
});
afterAll(async()=>{await pg?.close();});
beforeEach(async()=>{
  await pg.exec('DELETE FROM business_sync_worker; DELETE FROM business_sync_runs; DELETE FROM business_sync_settings; DELETE FROM rate_limits;');
  await pg.exec('DELETE FROM business_catalog_color_cache; DELETE FROM business_catalog_color_usage;');
  fixture.vision=[];
  fixture.bookingInputs=[];fixture.bookingServices=[];fixture.bookingUnavailable=false;
  fixture.cookie=token;fixture.calls=[];fixture.pages.clear();fixture.input=null;
  fixture.request=(url:URL,options:any,callback:any)=>{
    fixture.calls.push(url.href);
    const req:any=new EventEmitter();
    req.destroy=(error:any)=>{req.emit('error',error);req.emit('close');};
    req.end=()=>setImmediate(()=>{
      const page=fixture.pages.get(url.href)??fixture.pages.get(url.pathname+url.search)??{status:404};
      const response:any=new EventEmitter();
      response.statusCode=page.status??200;
      response.headers={'content-type':page.type??'text/html',...(page.location?{location:page.location}:{})};
      callback(response);response.emit('data',Buffer.from(page.body??''));response.emit('end');req.emit('close');
    });
    return req;
  };
  seedCatalog();
});

describe('owner business data sync',()=>{
  it('pages a large owner catalog in groups of twenty without returning gallery arrays',async()=>{
    const published=await firstPublished(),sql=fixture.sql;
    const entries=Array.from({length:25},(_,index)=>{
      const name='Studio-Set '+String(index).padStart(2,'0'),url=host+'/products/extra-'+index;
      return {name,category:'Apparel',description:'Training set.',url,photo:{url:host+'/media/extra-'+index+'.jpg',source:{url}},
        gallery:{ownerUrl:url,source:{url},photos:Array.from({length:24},(_,n)=>({url:host+'/media/'+index+'-'+n+'.jpg'}))}};
    });
    await sql`INSERT INTO business_sync_products(business_id,run_id,product_key,name_key,confidence,product)
      SELECT ${businessId},${published.run!.id},p->>'url',lower(replace(p->>'name','-',' ')),100,p
      FROM jsonb_array_elements(${JSON.stringify(entries)}::jsonb) p`;
    const first=await readBrainCatalog(businessId,1,'Studio set'),last=await readBrainCatalog(businessId,2,'Studio set');
    expect(first.total).toBe(25);expect(first.products).toHaveLength(20);expect(last.products).toHaveLength(5);
    expect(first.products[0].gallerySummary).toEqual({count:24,limited:false});
    expect(first.products.every(product=>!product.gallery)).toBe(true);
    expect(new Set([...first.products,...last.products].map(product=>product.url)).size).toBe(25);
    expect((await readBrainCatalog(otherId)).total).toBe(0);
  });

  it('shows only published owner-scoped catalog details and projects full galleries out before database transfer',async()=>{
    const unpublished=await readBrainCatalog(businessId);
    expect(unpublished.total).toBe(0);
    const published=await firstPublished(),sql=fixture.sql;
    const [owner]=await sql`SELECT owner_user_id AS id FROM business_memberships WHERE business_id=${businessId}`;
    const summary=await readBrainSummary(businessId,owner.id);
    expect(summary).toMatchObject({products:9,pending:0,channels:0,partial:false,website:host+'/'});
    expect(summary.sourcePages.some(page=>page.url===host+'/contact')).toBe(true);
    expect(summary.facts.some(fact=>fact.kind==='email'&&fact.value==='sales@studio-one.com')).toBe(true);
    const selected=await readBrainCatalog(businessId,1,'Moonlight');
    expect(selected.total).toBe(1);expect(selected.products[0].url).toBe(productUrl);
    const response=await ownerCatalog(new Request(app+'/api/owner/catalog?slug=sync-store&q=Moonlight'));
    expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toContain('no-store');
    const result=await response.json();
    expect(result.products[0].card).toMatchObject({name:'Moonlight Bodysuit',url:productUrl});
    expect(result.products[0].gallery).toBeUndefined();
    expect((await ownerCatalog(new Request(app+'/api/owner/catalog?slug=other-store'))).status).toBe(403);
    for(const page of ['0','-1','1001','1e2'])expect((await ownerCatalog(new Request(app+'/api/owner/catalog?slug=sync-store&page='+page))).status).toBe(400);
    await sql`UPDATE business_sync_runs SET status='review',catalog_live=false WHERE id=${published.run!.id}`;
    expect((await readBrainCatalog(businessId)).total).toBe(0);
    expect((await readBrainSummary(businessId,owner.id)).pendingSync).toBe(1);
  });

  it('publishes multiple product photos, reports missing coverage and serves a compact chat gallery without image downloads',async()=>{
    fixture.pages.set('/products/legacy-code',{body:item('Moonlight Bodysuit').replace('</main>',
      `<div data-product-gallery><img src="${productPhoto}" alt="Moonlight Bodysuit in Black">
      <img src="/media/back.jpg" alt="Moonlight Bodysuit in Black back">
      <img src="/media/detail.jpg" alt="Moonlight Bodysuit detail"></div></main>`)});
    const published=await firstPublished();
    expect(published.run?.media).toMatchObject({with_photos:1,without_photos:8,photos:3,capped:0});
    const data=await readSyncedBusinessData(businessId,'Moonlight',[]);
    expect(data?.products[0].gallery).toBeUndefined();expect(data?.products[0].gallerySummary).toEqual({count:3,limited:false});
    const result=await chat(new Request(app+'/api/chat',{method:'POST',headers:{origin:app,'Content-Type':'application/json'},
      body:JSON.stringify({slug:'sync-store',session_id:randomUUID(),message:'Patingin ng Moonlight Bodysuit'})}));
    expect(result.status).toBe(200);
    const card=(await result.json()).product_cards[0];
    expect(card.photoGallery).toMatchObject({count:3,href:expect.stringContaining('/api/public/business/sync-store/photos?product=')});
    const response=await productPhotos(new Request(app+card.photoGallery.href),{params:Promise.resolve({slug:'sync-store'})});
    expect(response.status).toBe(200);expect((await response.json()).photos).toHaveLength(3);
    expect(fixture.calls.some(url=>url.includes('/media/'))).toBe(false);
  });

  it('finds portfolio categories and publishes work samples independently of the product catalog',async()=>{
    fixture.pages.clear();
    const galleries=[['/beauty','Beauty'],['/creative','Creative'],['/editorial','Editorial'],['/headshotd','Headshots'],['/events','Events']];
    fixture.pages.set('/robots.txt',{body:'User-agent: *\nAllow: /'});
    fixture.pages.set('/sitemap.xml',{type:'text/xml',body:`<urlset><url><loc>${host}/events</loc></url></urlset>`});
    fixture.pages.set('/',{body:`<nav>
      ${galleries.slice(0,4).map(([path,name])=>`<a href="${path}">${name}</a>`).join('')}
      <a href="/bio">Bio</a><a href="/contact">Contact</a><a href="/services">Services</a></nav>
      <main><h1>Studio One Makeup</h1><p>We offer makeup and styling for special occasions.</p></main>`});
    fixture.pages.set('/bio',{body:'<title>Bio</title><main>Studio One provides makeup and hairstyling for events.</main>'});
    fixture.pages.set('/contact',{body:'<title>Contact</title><main>Email booking@studio-one.com for makeup inquiries.</main>'});
    fixture.pages.set('/services',{body:'<title>Services</title><main>Bridal makeup includes a consultation before the wedding.</main>'});
    for(const [path,name] of galleries){
      const photos=[1,2,3].map(index=>{
        const imagePath=path==='/creative'&&index===1?'/beauty':path;
        return `<img src="/media${imagePath}-${index}.jpg" alt="${name} look ${index}">`;
      }).join('');
      const page=`<title>${name} | Studio One</title><header><img src="/media/header.jpg"></header><main>${photos}</main>`;
      fixture.pages.set(path,{body:path==='/headshotd'?page+'<!--'+' '.repeat(780_000)+'-->':page});
    }
    await action('configure',{url:host,frequency:'manual'});
    await action('start',{},202);
    await runBusinessSync();
    const staged=await state();
    expect(staged.run).toMatchObject({status:'review',product_count:0,unavailable:0,media:{photos:0}});
    expect(staged.published.galleries).toEqual([]);
    expect(staged.review?.galleries.map(gallery=>[new URL(gallery.url).pathname,gallery.photos.length]).sort())
      .toEqual(galleries.map(([path])=>[path,3]).sort());
    const published=await action('publish',{run_id:staged.run?.id,confirmed:true});
    expect(published.published.galleries).toEqual(staged.review?.galleries);

    const data=await readSyncedBusinessData(businessId,'Do you have samples?',[]);
    const pages=data?.knowledge??[];
    expect(pages.find(page=>page.url===host+'/services')?.text).toContain('Bridal makeup includes a consultation');
    const reply=messengerSamples('Do you have samples?',conversationGalleries(pages),pages)!;
    const media=messengerPhotoTemplate(storeMessageMedia(reply.text,{gallery_cards:reply.galleries}));
    const elements=media?.attachment.payload.elements??[];
    expect(elements).toHaveLength(3);
    expect(elements.find(element=>element.buttons[0].url===host+'/creative')?.image_url).toBe(host+'/media/creative-2.jpg');
    expect(new Set(elements.map(element=>element.image_url)).size).toBe(3);
    for(const element of elements){
      expect(published.published.galleries.find(gallery=>gallery.url===element.buttons[0].url)?.photos.map(photo=>photo.url))
        .toContain(element.image_url);
    }
    expect(fixture.calls.some(url=>url.includes('/media/'))).toBe(false);
    expect(fixture.vision).toHaveLength(0);
  });

  it('prepares booking drafts in the website sync, reuses service text and leaves saved bookings in the owner calendar',async()=>{
    fixture.pages.clear();
    const home='<title>Studio One Makeup</title><main>A makeup studio for special events. <a href="/services">Services</a>';
    const services='<title>Makeup Services</title><main>Bridal Makeup costs USD 350–600 and takes 90–120 minutes. Glamour Makeup costs USD 200 and takes 60 minutes.';
    fixture.pages.set('/',{body:home+'</main>'});
    fixture.pages.set('/services',{body:services+'</main>'});
    fixture.pages.set('/robots.txt',{body:'User-agent: *\nAllow: /'});
    fixture.pages.set('/sitemap.xml',{type:'text/xml',body:`<urlset><url><loc>${host}/services</loc></url></urlset>`});
    const exact={name:'Glamour Makeup',description:'Makeup for special occasions',price_mode:'exact',duration_mode:'exact',currency:'USD',
      price:200,duration_minutes:60,price_text:'USD 200',duration_text:'60 minutes'} as const;
    fixture.bookingServices=[{...exact,name:'Bridal Makeup',price_mode:'range',duration_mode:'range',
      price:350,duration_minutes:90,price_text:'USD 350–600',duration_text:'90–120 minutes'},
      exact,{...exact,name:'Unlisted service'}];

    await action('configure',{url:host,frequency:'weekly'});
    await action('start',{},202);
    await runBusinessSync();
    const staged=await state();
    expect(staged.run?.status).toBe('review');
    expect(fixture.bookingInputs).toHaveLength(1);
    expect(fixture.bookingInputs[0]).toContain('Bridal Makeup costs');
    expect(staged.published.booking).toBeNull();
    expect(await readPublishedBookingDrafts(businessId)).toBeNull();
    const drafts=staged.review?.booking;
    expect(drafts).toEqual({status:'ready',suggestions:[
      expect.objectContaining({name:'Bridal Makeup',price:null,duration_minutes:null,price_text:'USD 350–600',duration_text:'90–120 minutes'}),
      expect.objectContaining(exact),
    ]});
    const published=await action('publish',{run_id:staged.run?.id,confirmed:true});
    expect(published.published.booking).toEqual(drafts);
    expect(await readPublishedBookingDrafts(businessId)).toEqual(drafts);
    const sql=fixture.sql;
    expect(await sql`SELECT id FROM services WHERE business_id=${businessId}`).toHaveLength(0);
    await sql`INSERT INTO services(business_id,name,duration_minutes,price,currency)
      VALUES(${businessId},'Glamour Makeup',75,180,'USD')`;
    const scheduled=async()=>{
      await sql`UPDATE business_sync_settings SET next_run_at=now()-interval '1 minute' WHERE business_id=${businessId}`;
      await runBusinessSync();
      return state();
    };
    try{
      fixture.pages.set('/',{body:home+' New lookbook available.</main>'});
      const refreshed=await scheduled();
      expect(refreshed.run?.status).toBe('published');
      expect(refreshed.run?.id).not.toBe(published.run?.id);
      expect(refreshed.published.booking).toEqual(drafts);
      expect(fixture.bookingInputs).toHaveLength(1);

      fixture.pages.set('/services',{body:services.replace('USD 200','USD 225')+'</main>'});
      fixture.bookingServices=[{...exact,price:225,price_text:'USD 225'}];
      expect((await scheduled()).published.booking?.suggestions[0].price).toBe(225);
      expect(fixture.bookingInputs).toHaveLength(2);

      fixture.pages.set('/services',{body:services.replace('USD 200','USD 240')+'</main>'});
      fixture.bookingUnavailable=true;
      const unavailable=await scheduled();
      expect(unavailable.run?.status).toBe('published');
      expect(unavailable.published.booking).toEqual({status:'unavailable',suggestions:[]});
      expect(fixture.bookingInputs).toHaveLength(3);
      expect((await sql`SELECT name,price,duration_minutes,active FROM services WHERE business_id=${businessId}`)
        .map((service:any)=>({...service,price:Number(service.price)}))).toEqual([
        {name:'Glamour Makeup',price:180,duration_minutes:75,active:true},
      ]);
    }finally{await sql`DELETE FROM services WHERE business_id=${businessId}`;}
  });

  it('crawls nested sitemaps and collection pagination, reviews once, then serves exact product evidence in live chat',async()=>{
    const config=await action('configure',{url:host,frequency:'weekly'});
    expect(config.settings).toMatchObject({approved:false,next_run_at:null,frequency:'weekly'});
    await action('start',{},202);
    expect((await ownerSync.POST(request('POST',{action:'start'}))).status).toBe(409);
    await action('advance');
    const staged=await state();
    expect(fixture.bookingInputs).toHaveLength(0);
    expect(staged.run).toMatchObject({status:'review',product_count:9,unavailable:0,limited:false});
    expect(staged.review?.products.find(product=>product.name==='Moonlight Bodysuit')).toMatchObject({
      url:productUrl,photo:{url:productPhoto},variants:[{size:'M',color:'Black',stock:'in_stock',price:{amount:900,currency:'PHP'}}],
    });
    expect(fixture.calls).toContain(host+'/collections/training?page=2');
    expect(fixture.calls).toContain(host+'/products/catalog-sitemap-item');
    expect(fixture.calls.every(url=>url.startsWith(host+'/')&&!url.includes('/media/'))).toBe(true);
    expect((await readSyncedBusinessData(businessId,'Moonlight',[]))?.catalog).toBeNull();
    expect((await ownerSync.POST(request('POST',{action:'publish',run_id:staged.run?.id}))).status).toBe(400);
    const published=await action('publish',{run_id:staged.run?.id,confirmed:true});
    expect(published.settings).toMatchObject({approved:true,next_run_at:expect.any(String)});
    expect(published.published.product_count).toBe(9);
    expect((await readSyncedBusinessData(otherId,'Moonlight',[]))?.products).toEqual([]);
    const result=await chat(new Request(app+'/api/chat',{
      method:'POST',headers:{origin:app,'Content-Type':'application/json'},
      body:JSON.stringify({slug:'sync-store',session_id:randomUUID(),message:'Patingin ng Moonlight Bodysuit in black size M'}),
    }));
    expect(result.status).toBe(200);
    expect((await result.json()).product_cards).toEqual([{name:'Moonlight Bodysuit',url:productUrl,photo:{url:productPhoto}}]);
    expect(fixture.input.catalog_snapshot.product_count).toBe(9);
    expect(fixture.input.evidence.some((entry:any)=>entry.text.includes('sales@studio-one.com'))).toBe(true);
  });

  it('keeps the published catalog after a partial scheduled run and publishes the next complete refresh',async()=>{
    const first=await firstPublished();
    const sql=fixture.sql;
    const due=()=>sql`UPDATE business_sync_settings SET next_run_at=now()-interval '1 minute' WHERE business_id=${businessId}`;
    await due();
    fixture.pages.set('/products/legacy-code',{status:503});
    await syncFunction(new Request(app+'/.netlify/functions/business-sync',{method:'POST',
      headers:{Authorization:`Bearer ${process.env.REMINDER_CRON_SECRET}`}}));
    const partial=await state();
    expect(partial.run).toMatchObject({status:'review',unavailable:1});
    expect(partial.published.catalog_at).toBe(first.published.catalog_at);
    expect((await readSyncedBusinessData(businessId,'Moonlight',[]))?.products[0].variants?.[0]?.price?.amount).toBe(900);
    await action('discard',{run_id:partial.run?.id});
    await due();
    fixture.pages.set('/products/legacy-code',{body:item('Moonlight Bodysuit',1100)});
    await runBusinessSync();
    expect((await state()).run?.status).toBe('published');
    expect((await readSyncedBusinessData(businessId,'Moonlight',[]))?.products[0].variants?.[0]?.price?.amount).toBe(1100);
    const old=(await sql`SELECT count(*)::int AS total FROM business_sync_products WHERE business_id=${businessId}`)[0].total;
    expect(old).toBe(9);
  });

  it('stages CSV variants for review without replacing the published site pages',async()=>{
    await firstPublished();
    const form=new FormData();
    form.set('file',new File([
      'name,product_url,description,sku,size,color,price,currency,stock,image_url\n'+
      'Archive Tee,https://studio-one.com/products/archive?variant=1,"Soft, cool fabric",TEE-M,M,Black,550,PHP,in_stock,https://studio-one.com/media/tee.jpg\n'+
      'Archive Tee,https://studio-one.com/products/archive?variant=2,,TEE-L,L,White,570,PHP,out_of_stock,',
    ],'catalog.csv',{type:'text/csv'}));
    const result=await ownerSync.POST(request('POST',form));
    const staged=await result.json() as SyncState;
    expect(result.status,JSON.stringify(staged)).toBe(201);
    expect(staged.review?.products[0].variants).toHaveLength(2);
    expect(staged.published.product_count).toBe(9);
    await action('publish',{run_id:staged.run?.id,confirmed:true});
    const catalog=await readSyncedBusinessData(businessId,'TEE-L',[]);
    expect(catalog?.products[0]).toMatchObject({name:'Archive Tee',variants:[{sku:'TEE-M',size:'M',color:'Black',stock:'in_stock'},{sku:'TEE-L',size:'L',color:'White',stock:'out_of_stock'}]});
    expect(catalog?.knowledge?.some(page=>page.url===host+'/contact')).toBe(true);
    expect(catalog?.catalog?.product_count).toBe(1);
  });

  it('rejects cross-tenant requests and a background invocation without its server secret',async()=>{
    expect((await ownerSync.GET(request('GET',undefined,{slug:'other-store'}))).status).toBe(403);
    expect((await ownerSync.POST(request('POST',{action:'start'},{origin:'https://outside.com'}))).status).toBe(403);
    await action('configure',{url:host,frequency:'manual'});
    await action('start',{},202);
    await syncFunction(new Request(app+'/.netlify/functions/business-sync',{method:'POST'}));
    expect((await state()).run?.status).toBe('queued');
    expect(fixture.calls).toHaveLength(0);
  });

  it('resumes an interrupted scan from the saved page and respects the worker lease',async()=>{
    await action('configure',{url:host,frequency:'manual'});
    const start=await action('start',{},202);
    const runId=start.run!.id,sql=fixture.sql,worker=randomUUID();
    await sql`INSERT INTO business_sync_worker(singleton,token,expires_at) VALUES(true,${worker},now()+interval '2 minutes')`;
    expect((await runBusinessSync()).worked).toBe(false);
    await sql`UPDATE business_sync_worker SET expires_at=now()-interval '1 second'`;
    await sql`UPDATE business_sync_runs SET status='running',worker_token=${worker} WHERE id=${runId}`;
    await sql`INSERT INTO business_sync_pages(business_id,run_id,url,kind,priority,status,business_page)
      VALUES(${businessId},${runId},${host+'/'},'home',100,'read',${JSON.stringify({
        url:host+'/',title:'Studio One',text:'Published studio training clothes and activewear.',
      })}::jsonb)`;
    await sql`INSERT INTO business_sync_pages(business_id,run_id,url,kind,priority) VALUES(${businessId},${runId},${productUrl},'product',60)`;
    expect((await runBusinessSync()).worked).toBe(true);
    expect(fixture.calls).not.toContain(host+'/');
    expect((await state()).run).toMatchObject({status:'review',checked:2,product_count:1});
  });

  it('carries an unclear color through the actual crawler, image preparation, review and published retrieval',async()=>{
    fixture.pages.set('/products/legacy-code',{body:item('Moonlight Bodysuit').replace('Black','Moon Mist')});
    const image=await sharp({create:{width:500,height:500,channels:3,background:'#ffffff'}}).png().toBuffer();
    fixture.pages.set('/media/moonlight.jpg',{type:'image/png',body:image});
    await action('configure',{url:host,frequency:'manual'});await action('start',{},202);await runBusinessSync();
    const staged=await state();
    expect(staged.run).toMatchObject({status:'review',color_requests:1,colors_checked:9});
    expect(staged.review?.products.find(product=>product.name==='Moonlight Bodysuit')?.catalogColors?.entries[0])
      .toMatchObject({label:'Moon Mist',families:['white'],basis:'photo'});
    expect(fixture.vision).toHaveLength(1);
    expect(fixture.vision[0].input[0].content[1].image_url).toMatch(/^data:image\/jpeg;base64,/);
    await action('publish',{run_id:staged.run!.id,confirmed:true});
    expect((await readSyncedBusinessData(businessId,'may puti ba?',[]))?.products[0].name).toBe('Moonlight Bodysuit');
  });

  it('finishes and publishes a www website whose robots and homepage redirect to the apex host',async()=>{
    const www='https://www.studio-one.com';
    fixture.pages.set(www+'/robots.txt',{status:301,location:host+'/robots.txt'});
    fixture.pages.set(www+'/',{status:301,location:host+'/'});
    await action('configure',{url:www,frequency:'weekly'});await action('start',{},202);await runBusinessSync();
    const staged=await state();
    expect(staged.run).toMatchObject({status:'review',product_count:9,unavailable:0});
    expect(staged.review?.pages.some(page=>page.url===host+'/')).toBe(true);
    await action('publish',{run_id:staged.run!.id,confirmed:true});
    expect((await readSyncedBusinessData(businessId,'Moonlight',[]))?.products[0].url).toBe(productUrl);
  });

  it('uses calendar intervals for all schedule choices in the business timezone',async()=>{
    const sql=fixture.sql;
    const rows=await sql`SELECT frequency,halodesk_sync_next(frequency,'Asia/Manila','2026-01-31 04:00:00+00') AS next_run
      FROM unnest(ARRAY['manual','daily','every_other_day','weekly','monthly']) AS cadence(frequency)`;
    expect(rows.map((row:any)=>row.next_run?.toISOString()??null)).toEqual([
      null,'2026-02-01T04:00:00.000Z','2026-02-02T04:00:00.000Z','2026-02-07T04:00:00.000Z','2026-02-28T04:00:00.000Z',
    ]);
  });
});
