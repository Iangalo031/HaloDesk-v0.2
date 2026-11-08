import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {load} from 'cheerio';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {productGallery,productGalleryLimit} from '@/lib/product-gallery';
import {websiteProductData,websiteProductPage} from '@/lib/website-products';
import {websiteProductStatePhotos} from '@/lib/website-product-state';
import {normalizeProductCards,splitMessageMedia,storeMessageMedia} from '@/lib/product-media';
import {reviewedWebsiteFields} from '@/lib/website-review';
import {validateImport} from '@/lib/import-draft';
import {readSyncCsv} from '@/lib/business-sync-csv';

const fixture=vi.hoisted(()=>({sql:null as any,owner:null as any}));
vi.mock('@/lib/db',()=>({db:()=>fixture.sql}));
vi.mock('@/lib/owner-auth',()=>({getOwner:async()=>fixture.owner}));
import {attachCatalogGalleries,publishedGallery,galleryRequest} from '@/lib/catalog-gallery-server';
import {GET as publicPhotos} from '@/app/api/public/business/[slug]/photos/route';
import {GET as previewPhotos} from '@/app/api/preview/photos/route';
import {hashToken} from '@/lib/request-security';
import type {PreviewProduct} from '@/lib/preview-catalog';

const site=new URL('https://shop.example.org/products/studio'),source={url:site.href,checkedAt:'2026-11-09T00:00:00Z'};
const image=(n:number)=>`https://media.example.org/photos/${n}.jpg`;
const product:PreviewProduct={name:'Studio',url:site.href,category:'Apparel',description:'Training set.',
  photo:{url:image(0),source},gallery:productGallery(Array.from({length:24},(_,n)=>({url:image(n)+'?v=abcdef123456&token='+('a'.repeat(400)),colors:['Moon Mist']})),source)};

describe('bounded product gallery discovery',()=>{
  it('captures structured angles and exact variant images without fetching any image',()=>{
    const products=websiteProductData([{'@type':'ProductGroup',name:'Studio',url:site.href,image:[image(0),image(1)],
      hasVariant:[{'@type':'Product',color:'Black',size:'M',image:[image(2),image(3)],sku:'ST-B-M'},
        {'@type':'Product',color:'White',size:'L',image:[image(4)]}]}],site,source.checkedAt,'Studio');
    expect(products[0].gallery?.photos).toHaveLength(5);
    expect(products[0].gallery?.photos[2]).toMatchObject({url:image(2),colors:['Black'],skus:['ST-B-M']});
    expect(products[0].gallery?.photos[4]).toMatchObject({url:image(4),colors:['White']});
  });
  it('includes hidden carousel slides in a product media region and excludes recommendations, logos and size charts',()=>{
    const $=load(`<main><h1>Studio</h1><div data-product-gallery><img src="${image(0)}" alt="Studio">
      <div aria-hidden="true"><img src="${image(1)}" alt="Studio back"></div>
      <img src="${image(6)}" alt="Size chart"></div>
      <aside><img src="${image(7)}" alt="Studio"></aside>
      <a href="/products/other"><img src="${image(8)}" alt="Studio"></a></main>`);
    expect(websiteProductPage($,site,source.checkedAt,[])?.gallery?.photos.map(p=>p.url)).toEqual([image(0),image(1)]);
  });
  it('reads public Next product props but rejects unrelated items and executable scripts',()=>{
    const props={product:{id:'studio',name:'Studio',imageUrl:image(0),colors:[{name:'Moon Mist',imageUrl:image(1)},{name:'Black',imageUrl:image(2)}]}};
    const frame='a:'+JSON.stringify(['$',null,null,props])+'\n';
    const $=load(`<script>self.__next_f.push(${JSON.stringify([1,frame])})</script>
      <script>self.__next_f.push((globalThis.executed=true,${JSON.stringify([1,frame])}))</script>`);
    const result=websiteProductStatePhotos($,site,'Studio');
    expect(result.photos).toHaveLength(3);expect(result.photos[1].colors).toEqual(['Moon Mist']);
    expect(websiteProductStatePhotos($,new URL('https://shop.example.org/products/other'),'Studio').photos).toEqual([]);
    expect((globalThis as any).executed).toBeUndefined();
  });
  it('keeps a longer exact color label from being assigned to a different shorter option',()=>{
    const $=load(`<main><h1>Studio</h1><fieldset><legend>Color</legend>
      <button type="button">Light</button><button type="button">Light Yellow</button></fieldset>
      <img src="${image(0)}" alt="Studio in Light Yellow back"></main>`);
    const item=websiteProductPage($,site,source.checkedAt,[])!;
    expect(item.colorPhotos?.map(photo=>photo.label)).toEqual(['Light Yellow']);
    expect(item.gallery?.photos[0].colors).toEqual(['Light Yellow']);
  });
  it('deduplicates declared thumbnail pairs but preserves different color/version URLs, and reports caps',()=>{
    const gallery=productGallery([{url:image(0)+'?color=white'},{url:image(0)+'?color=black'},
      {url:image(2),thumbnailUrl:image(3),colors:['Black']},{url:image(3),colors:['White']},
      {url:'data:image/png;base64,secret'},{url:'https://media.example.org/logo.svg'}],source)!;
    expect(gallery.photos).toHaveLength(3);expect(gallery.photos[2].colors).toEqual(['Black','White']);
    const capped=productGallery(Array.from({length:40},(_,i)=>({url:image(i)})),source)!;
    expect(capped.photos).toHaveLength(productGalleryLimit);expect(capped.limited).toBe(true);
  });
  it('accepts CSV galleries and exact per-color associations without downloading photos',async()=>{
    const file=new File(['name,product_url,color,image_url,gallery_image_urls\nStudio,'+site.href+',Moon Mist,'+image(0)+','+image(1)+'|'+image(2)],'catalog.csv');
    const [item]=await readSyncCsv(file);expect(item.gallery?.photos).toHaveLength(3);
    expect(item.gallery?.photos.every(photo=>photo.colors?.[0]==='Moon Mist')).toBe(true);
  });
  it('omits all associated media when the owner excludes product photos',()=>{
    const draft={...validateImport({}),products:[{...product,colorPhotos:[{label:'Moon Mist',photo:{url:image(0)},source}],
      variants:[{size:'M',color:'Moon Mist',price:null,stock:null,url:site.href,source,photo:{url:image(0)}}]}]};
    const approved=reviewedWebsiteFields(draft,{excluded_product_photos:['Studio']}).products![0];
    expect(approved.photo).toBeUndefined();expect(approved.gallery).toBeUndefined();expect(approved.colorPhotos).toBeUndefined();
    expect(approved.variants![0].photo).toBeUndefined();
  });
  it('saves only a validated gallery reference in chat history, never the full gallery',()=>{
    const answer=attachCatalogGalleries({reply:'Studio',product_cards:[{name:'Studio',url:site.href,photo:product.photo}]},[product],'/api/public/business/studio/photos');
    const saved=storeMessageMedia(answer.reply,answer);
    expect(saved.length).toBeLessThan(700);expect(saved).not.toContain('a'.repeat(400));
    expect(splitMessageMedia(saved).cards[0].photoGallery?.count).toBe(24);
    expect(normalizeProductCards([{name:'Studio',url:site.href,photoGallery:{href:'https://evil.org/photos',count:24}}])[0].photoGallery).toBeUndefined();
  });
});

let pg:PGlite,business:string,other:string,run:string;
beforeAll(async()=>{
  pg=new PGlite();
  await pg.exec(`CREATE TABLE businesses(id uuid PRIMARY KEY,slug text UNIQUE,active boolean);
    CREATE TABLE business_sync_runs(id uuid PRIMARY KEY,business_id uuid,status text,catalog_live boolean);
    CREATE TABLE business_sync_products(business_id uuid,run_id uuid,product jsonb);
    CREATE TABLE import_jobs(id uuid,business_id uuid,status text,draft jsonb,applied_at timestamptz,created_at timestamptz);
    CREATE TABLE preview_sessions(id uuid,token_hash text,draft jsonb,owner_user_id text,reviewed boolean,revision int,expires_at timestamptz);`);
  await pg.exec(readFileSync('db/migrate-v0.9.13.sql','utf8'));
  await pg.exec(readFileSync('db/migrate-v0.9.13.sql','utf8')); // An interrupted deployment can safely reapply it.
  fixture.sql=async(strings:TemplateStringsArray,...values:unknown[])=>(await pg.query(strings.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),values)).rows;
  business=randomUUID();other=randomUUID();run=randomUUID();
  await fixture.sql`INSERT INTO businesses VALUES(${business},'studio',true),(${other},'other',true)`;
  await fixture.sql`INSERT INTO business_sync_runs(id,business_id,status,catalog_live) VALUES(${run},${business},'published',true)`;
  await fixture.sql`INSERT INTO business_sync_products VALUES(${business},${run},${JSON.stringify(product)}::jsonb)`;
});
afterAll(async()=>{await pg?.close();});

describe('small database results and scoped metadata delivery',()=>{
  it('projects galleries out inside Postgres while retaining a count for chat and review',async()=>{
    const [row]=await fixture.sql`SELECT halodesk_catalog_compact(product) AS compact,product AS full FROM business_sync_products LIMIT 1`;
    expect(row.compact.gallery).toBeUndefined();expect(row.compact.gallerySummary).toEqual({count:24,limited:false});
    expect(JSON.stringify(row.compact).length).toBeLessThan(JSON.stringify(row.full).length/15);
    const [draft]=await fixture.sql`SELECT halodesk_catalog_draft(${JSON.stringify({products:[product]})}::jsonb) AS value`;
    expect(draft.value.products[0].gallery).toBeUndefined();
  });
  it('returns four references per request, and never fetches source image bytes',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    try{
      const first=await publishedGallery('studio',site.href,0),last=await publishedGallery('studio',site.href,20);
      expect(first).toMatchObject({count:24,next:4});expect(first.photos).toHaveLength(4);
      expect(last).toMatchObject({count:24,next:null});expect(last.photos[0].url).toContain('/20.jpg');
      expect(fetcher).not.toHaveBeenCalled();
    }finally{vi.unstubAllGlobals();}
  });
  it('does not expose another business, drafts or arbitrary requested URLs; validates offsets',async()=>{
    await expect(publishedGallery('other',site.href,0)).rejects.toMatchObject({status:404});
    const request=new Request('https://halodesk.example.org/api/public/business/studio/photos?product='+encodeURIComponent('https://evil.org/private'));
    expect((await publicPhotos(request,{params:Promise.resolve({slug:'studio'})})).status).toBe(404);
    for(const offset of ['1','-4','24','1e3','4.0'])expect(()=>galleryRequest(new Request('https://halodesk.example.org/photos?product='+encodeURIComponent(site.href)+'&offset='+offset))).toThrow();
    await fixture.sql`UPDATE business_sync_runs SET status='review' WHERE id=${run}`;
    await expect(publishedGallery('studio',site.href,0)).rejects.toMatchObject({status:404});
    await fixture.sql`UPDATE business_sync_runs SET status='published' WHERE id=${run}`;
  });
  it('guards preview galleries with the session, approval and owner identity',async()=>{
    const token='b'.repeat(64),id=randomUUID();
    await fixture.sql`INSERT INTO preview_sessions VALUES(${id},${hashToken(token)},${JSON.stringify({products:[product]})}::jsonb,'owner-one',true,1,now()+interval '1 hour')`;
    const request=()=>new Request('https://halodesk.example.org/api/preview/photos?product='+encodeURIComponent(site.href),{headers:{cookie:'halodesk_preview='+token}});
    fixture.owner=null;expect((await previewPhotos(request())).status).toBe(403);
    fixture.owner={id:'other-owner'};expect((await previewPhotos(request())).status).toBe(403);
    fixture.owner={id:'owner-one'};
    const response=await previewPhotos(request());expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await response.json()).photos).toHaveLength(4);
    await fixture.sql`UPDATE preview_sessions SET reviewed=false WHERE id=${id}`;
    expect((await previewPhotos(request())).status).toBe(403);
  });
});
