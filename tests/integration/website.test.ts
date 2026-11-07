import {beforeEach,describe,it,expect,vi} from 'vitest';
import {EventEmitter} from 'node:events';
const source=vi.hoisted(()=>({dns:[] as any[],pages:new Map<string,any>(),calls:[] as any[],request:null as any}));
vi.mock('node:dns/promises',()=>({lookup:async()=>source.dns}));
vi.mock('node:http',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
import {extractWebsite} from '@/lib/website-extract';
import {matchWebsiteProducts} from '@/lib/preview-catalog';
import {websiteProductData} from '@/lib/website-products';
import {readWebsiteBusinessFacts} from '@/lib/website-business';
import {buildWebsiteKnowledge} from '@/lib/website-knowledge';
beforeEach(()=>{
 source.dns=[{family:4,address:'8.8.8.8'}];source.calls=[];source.pages=new Map();
 source.request=(url:URL,options:any,callback:any)=>{
  source.calls.push({url:url.toString(),options});const req:any=new EventEmitter();req.destroy=(error:any)=>{req.emit('error',error);req.emit('close');};
  req.end=()=>setImmediate(()=>{const page=source.pages.get(url.pathname)||{status:404,body:''};const response:any=new EventEmitter();response.statusCode=page.status||200;response.headers={'content-type':'text/html',...page.headers};callback(response);response.emit('data',Buffer.from(page.body||''));response.emit('end');req.emit('close');});return req;
 };
 source.pages.set('/robots.txt',{status:200,body:'User-agent: *\nAllow: /'});
});
describe('public crawler with controlled HTTP/DNS',()=>{
 it('preserves header and footer business contacts in the actual model knowledge',async()=>{
  source.pages.set('/',{body:'<header>Call 02-8123-4567</header><main>Welcome to our local studio. We offer professional photography and creative workshops for visitors.</main><footer>Email bookings@example.org</footer>'});
  const result=await extractWebsite('https://studio-one.com',{includeKnowledge:true});
  const knowledge=buildWebsiteKnowledge(result.businessPages,result.source);
  expect(knowledge[0].text).toContain('02-8123-4567');
  expect(knowledge[0].text).toContain('bookings@example.org');
  expect(knowledge[0].text).toContain('creative workshops');
 });
 it('reads actual response text, follows only same-origin candidates, and pins the checked IP',async()=>{
  source.pages.set('/',{body:'<title>Studio One</title><main>Consultation PHP 500 for 30 minutes. We are a local consultation studio with services for visitors. All prices require source review.</main><a href="/services">Services</a><a href="https://elsewhere.com/pricing">Pricing</a>'});
  source.pages.set('/services',{body:'<main>Consultation service costs PHP 500 and lasts 30 minutes. Our business serves visitors by appointment. Contact us for availability.</main>'});
  const result=await extractWebsite('https://studio-one.com');expect(result.pages).toEqual(['https://studio-one.com/','https://studio-one.com/services']);expect(result.text).toContain('PHP 500');expect(result.text).not.toContain('Willow');
  expect(source.calls.every(c=>new URL(c.url).hostname==='studio-one.com')).toBe(true);
  expect(source.calls.every(c=>c.options.family===4)).toBe(true);
  const callback=vi.fn();source.calls[0].options.lookup('studio-one.com',{},callback);expect(callback).toHaveBeenCalledWith(null,'8.8.8.8',4);
 });
 it('keeps catalog text readable and finds actual product destinations in HTML and structured data',async()=>{
  source.pages.set('/',{body:'<main><a href="/products/angge?utm_source=homepage"><h3>Angge</h3><p>High-rise leggings for active days with a streamlined fit and comfortable stretch.</p></a><div><span>Short Leggings</span><span>₱2,229</span></div><a href="https://elsewhere.com/products/fake">Fake</a><a href="/checkout">Checkout</a></main><script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Short Leggings","url":"/products/short-leggings"}]}</script>'});
  const result=await extractWebsite('https://studio-one.com');
  expect(result.text).toContain('Angge High-rise leggings');
  expect(result.text).toContain('Short Leggings ₱2,229');
  expect(result.productLinks).toEqual([
   {label:'Angge',url:'https://studio-one.com/products/angge'},
   {label:'Short Leggings',url:'https://studio-one.com/products/short-leggings'},
  ]);
 });
 it('prioritizes Contact and follows a linked Bio found on a services page',async()=>{
  const root='https://studio-one.com';
  source.pages.set('/',{body:'<main>Studio One offers bridal makeup and styling in Los Angeles. For policies and personal consultation, browse the site.</main><a href="/services-2">Reviews</a><a href="/services-2-1">Services</a><a href="/contact">Contact</a>'});
  source.pages.set('/services-2-1',{body:'<title>Services | Studio One</title><main>Bridal makeup. Travel fee (starting at $35 within 8 miles of Los Angeles)</main><a href="/bio">Bio</a>'});
  source.pages.set('/contact',{body:'<title>Contact | Studio One</title><main><h2>Mina Santos</h2><p>M 310.555.0118</p><p>Email: makeup@example.org</p></main>'});
  source.pages.set('/bio',{body:'<title>Bio | Studio One</title><main><h2>Mina Santos</h2><p>Professional makeup artist and hair stylist.</p></main>'});
  const result=await extractWebsite(root,{includeCatalog:true});
  expect(result.pages).toEqual([root+'/',root+'/contact',root+'/services-2-1',root+'/bio']);
  expect(source.calls.some(call=>call.url===root+'/services-2')).toBe(false);
  const facts=readWebsiteBusinessFacts(result.businessPages,[{kind:'professional',value:'Mina Santos',quote:'Mina Santos Professional makeup artist and hair stylist.',source_url:root+'/bio'}]);
  expect(facts).toEqual(expect.arrayContaining([
   expect.objectContaining({kind:'email',value:'makeup@example.org',url:root+'/contact'}),
   expect.objectContaining({kind:'phone',value:'310.555.0118',url:root+'/contact'}),
   expect.objectContaining({kind:'professional',value:'Mina Santos',url:root+'/bio'}),
  ]));
 });
 it('captures work samples from the reviewed gallery region and leaves other page graphics out',async()=>{
  const root='https://studio-one.com';
  source.pages.set('/',{body:'<main>Studio One offers makeup and hairstyling for weddings, studio photos, and creative events.</main><a href="/portfolio">Portfolio</a>'});
  source.pages.set('/portfolio',{body:'<title>Beauty Gallery | Studio One</title><main><h1>Beauty</h1>'
   +'<img src="/hero.jpg" alt="Home banner"><section data-gallery><figure>'
   +'<img src="/work/bridal.jpg" srcset="/work/bridal-small.jpg 240w, /work/bridal.jpg 960w" alt="Bridal makeup"></figure>'
   +'<img src="/work/daytime.jpg" alt="Daytime makeup"><img src="/work/bridal.jpg" alt="Duplicate">'
   +'<img src="/logo.jpg" alt="Studio logo"><img src="https://127.0.0.1/photo.jpg" alt="Private image">'
   +'<img hidden src="/work/hidden.jpg"><img width="1" height="1" src="/pixel.jpg"></section></main>'});
  const result=await extractWebsite(root,{includeKnowledge:true});
  const page=result.businessPages.find(item=>item.url===root+'/portfolio');
  expect(page?.galleryPhotos).toEqual([
   {url:root+'/work/bridal.jpg',thumbnailUrl:root+'/work/bridal-small.jpg',alt:'Bridal makeup'},
   {url:root+'/work/daytime.jpg',alt:'Daytime makeup'},
  ]);
  expect(result.businessPages[0].galleryPhotos).toBeUndefined();
  expect(source.calls.some(call=>/\.jpg$/.test(call.url))).toBe(false);
 });
 it('keeps unfamiliar pages linked from a scanned page and omits hidden and navigation content',async()=>{
  const root='https://studio-one.com';
  source.pages.set('/',{body:'<main>Our studio has a variety of workshops for professional artists. Visit the service pages for details about courses and instructions.</main><a href="/services">Services</a>'});
  source.pages.set('/services',{body:'<main>We host studio sessions for small groups.</main><a href="/bring">Before your visit</a><a href="/logout">Log out</a>'});
  source.pages.set('/bring',{body:'<title>Before your visit</title><main><h1>What to bring</h1><p>Each guest should bring a signed release.</p><p hidden>Staff-only security code.</p><nav>Home Services</nav></main>'});
  const result=await extractWebsite(root,{includeKnowledge:true});
  expect(result.pages).toContain(root+'/bring');
  expect(source.calls.some(call=>call.url===root+'/logout')).toBe(false);
  const policy=buildWebsiteKnowledge(result.businessPages,result.source).find(page=>page.url===root+'/bring');
  expect(policy?.text).toContain('Each guest should bring a signed release.');
  expect(policy?.text).not.toMatch(/security code|Home Services/);
 });
 it('requires explicit business-role evidence and rejects testimonials, former roles, and outside citations',()=>{
  const bio='https://studio-one.com/bio',reviews='https://studio-one.com/reviews';
  const about='Former owner: Nora Tan. The studio is owned by Mina Santos. The website is managed by Juno Reyes.';
  const pages=[{url:bio,title:'Bio',text:about},{url:reviews,title:'Reviews',text:'My favorite artist. Owner: Juno Reyes.'}];
  const claims=[
   {kind:'owner',value:'Nora Tan',quote:'owner: Nora Tan',source_url:bio},
   {kind:'owner',value:'Mina Santos',quote:'The studio is owned by Mina Santos.',source_url:bio},
   {kind:'manager',value:'Juno Reyes',quote:'The website is managed by Juno Reyes.',source_url:bio},
   {kind:'owner',value:'Juno Reyes',quote:'Owner: Juno Reyes.',source_url:reviews},
   {kind:'owner',value:'Juno Reyes',quote:'Owner: Juno Reyes.',source_url:'https://other.com/about'},
  ];
  expect(readWebsiteBusinessFacts(pages,claims)).toEqual([{kind:'owner',value:'Mina Santos',quote:'The studio is owned by Mina Santos.',url:bio}]);
 });
 it('keeps published contact labels and separates a company milestone from professional experience',async()=>{
  const root='https://studio-one.com',about=root+'/about',contact=root+'/contact';
  source.pages.set('/',{body:'<main>Studio One is a photography business. Visit our website for more information about our team and service options.</main><a href="/about">About</a><a href="/contact">Contact</a>'});
  source.pages.set('/about',{body:'<title>About | Studio One</title><main><p>Our studio opened in 2014.</p><p>I have worked as a photographer for 18 years.</p></main>'});
  source.pages.set('/contact',{body:'<title>Contact | Studio One</title><main><p>Mobile: +63 917 555 0118</p><p hidden>Phone: +63 917 555 0199</p></main>'});
  const result=await extractWebsite(root,{includeCatalog:true});
  const facts=readWebsiteBusinessFacts(result.businessPages,[]);
  expect(facts).toEqual(expect.arrayContaining([
   {kind:'phone',value:'+63 917 555 0118',quote:'Mobile: +63 917 555 0118',url:contact},
   {kind:'business_history',value:'Our studio opened in 2014.',quote:'Our studio opened in 2014.',url:about},
   {kind:'professional_history',value:'I have worked as a photographer for 18 years.',quote:'I have worked as a photographer for 18 years.',url:about},
  ]));
  expect(facts.some(fact=>fact.value.includes('0199'))).toBe(false);
 });
 it('reads variant offers from bounded product pages and ties a badge to its own card',async()=>{
  const root='https://studio-one.com';
  source.pages.set('/robots.txt',{body:'User-agent: *\nDisallow: /products/private'});
  source.pages.set('/',{body:`<main><p>Studio One features training apparel. Browse our selection, including shorts and exercise sets made for an active lifestyle.</p>
   <article class="product-card"><h3>Edzz</h3><span>Bestseller</span><a href="/products/edzz?utm_source=home">View item</a></article>
   <article><a href="/products/shorts"><h3>Training Shorts</h3></a></article>
   <a href="/products/private"><h3>Hidden</h3></a><a href="/products/redirected"><h3>Redirected</h3></a>
   <a href="/products/cart-redirect"><h3>Cart redirect</h3></a></main>`});
  source.pages.set('/products/edzz',{body:'<h1>Edzz</h1>'});
  source.pages.set('/products/shorts',{body:`<h1>Training Shorts</h1><script type="application/ld+json">${JSON.stringify({
   '@type':'ProductGroup',name:'Training Shorts',hasVariant:[
    {'@type':'Product',size:'L',color:'Black',offers:{'@type':'Offer',price:'870',priceCurrency:'PHP',availability:'https://schema.org/InStock',url:'/products/shorts?variant=1&tracking=remove'}},
    {'@type':'Product',size:'M',color:'White',offers:{'@type':'Offer',price:'530',availability:'https://schema.org/OutOfStock',url:'https://outside.com/products/shorts'}},
    {'@type':'Product',size:'XS',color:'Black',offers:{'@type':'AggregateOffer',lowPrice:'450',priceCurrency:'PHP',availability:'https://schema.org/InStock'}},
    {url:'/products/not-fetched?variant=9'},
   ],
  })}</script>`});
  source.pages.set('/products/redirected',{status:302,headers:{location:'https://outside.com/products/elsewhere'}});
  source.pages.set('/products/cart-redirect',{status:302,headers:{location:'/cart?add=1'}});
  const result=await extractWebsite(root,{includeCatalog:true});
  const products=matchWebsiteProducts([],result.productLinks,result.source,result.text,result.products);
  expect(products.find(product=>product.name==='Edzz')?.bestseller?.url).toBe(root+'/');
  const shorts=products.find(product=>product.name==='Training Shorts');
  expect(shorts?.bestseller).toBeUndefined();
  expect(shorts?.variants).toMatchObject([
   {size:'L',color:'Black',price:{amount:870,currency:'PHP'},stock:'in_stock',url:root+'/products/shorts?variant=1',source:{url:root+'/products/shorts'}},
   {size:'M',color:'White',price:null,stock:'out_of_stock',url:null},
   {size:'XS',color:'Black',price:null,stock:null},
  ]);
  expect(source.calls.map(call=>call.url)).not.toContain(root+'/products/private');
  expect(source.calls.every(call=>!/(outside\.com|\/cart\?|not-fetched)/.test(call.url))).toBe(true);
 });
 it('omits expired and conflicting offers and rejects a product link with a different observed name',()=>{
  const page=new URL('https://studio-one.com/products/studio-mat');
  const offer=(price:number,availability:string)=>({'@type':'Offer',price,priceCurrency:'PHP',availability});
  const observations=websiteProductData([{
   '@type':'ProductGroup',name:'Studio Mat',hasVariant:[
    {'@type':'Product',size:'Large',color:'Black',offers:[offer(810,'InStock'),offer(990,'OutOfStock')]},
    {'@type':'Product',size:'Medium',color:'Black',offers:{...offer(790,'InStock'),priceValidUntil:'2000-01-01',availabilityStarts:'2090-01-01'}},
   ],
  }],page,'2026-11-06T07:00:00Z','Studio Mat');
  expect(observations[0].variants).toMatchObject([{price:null,stock:null},{price:null,stock:null}]);
  const products=matchWebsiteProducts([{name:'Angge',url:null,description:'',category:''}],[{label:'Angge',url:page.href}],page.origin,'Angge',observations);
  expect(products.find(product=>product.name==='Angge')).toMatchObject({url:null});
  expect(products.find(product=>product.name==='Angge')?.variants).toBeUndefined();
  expect(products.find(product=>product.name==='Studio Mat')?.url).toBe(page.href);
 });
 it('pairs images with scanned products and keeps generic or related images out of the catalog',async()=>{
  const root='https://studio-one.com',cdn='https://media.studio-one.com';
  source.pages.set('/',{body:`<main><p>Studio One offers training gear and activewear. Our product pages include catalog details, descriptions and options for shoppers.</p>
   <a href="/products/mat"><h3>Studio Mat</h3></a>
   <a href="/products/top"><h3>Trail Top</h3></a>
   <a href="/products/bottle"><h3>Steel Bottle</h3></a></main>`});
  source.pages.set('/products/mat',{body:`<h1>Studio Mat</h1><script type="application/ld+json">${JSON.stringify({
   '@type':'Product',name:'Studio Mat',image:{'@type':'ImageObject',contentUrl:cdn+'/mat.webp',thumbnailUrl:cdn+'/mat-small.webp'},
  })}</script>`});
  source.pages.set('/products/top',{body:`<main><h1>Trail Top</h1>
   <div class="related-products"><img alt="Trail Top" src="${cdn}/wrong.jpg"></div>
   <div data-product-gallery>
    <a href="/products/mat"><img alt="Studio Mat" src="${cdn}/mat.webp"></a>
    <img alt="Trail Top" width="1" height="1" src="${cdn}/tracking.png">
    <img alt="Trail Top" src="/placeholder.svg" data-src="/media/top.jpg"
     srcset="/media/top-small.jpg 240w, /media/top.jpg 1000w">
   </div></main>`});
  source.pages.set('/products/bottle',{body:`<meta property="og:image" content="${cdn}/banner.jpg">
   <main><h1>Steel Bottle</h1><button>Add to cart</button><img src="${cdn}/banner.jpg">
   <div data-product-gallery><img src="data:image/png;base64,aaaa"><img src="https://127.0.0.1/secret.jpg"></div></main>`});
  const scan=await extractWebsite(root,{includeCatalog:true});
  const products=matchWebsiteProducts([],scan.productLinks,scan.source,scan.text,scan.products);
  expect(products.find(p=>p.name==='Studio Mat')?.photo).toMatchObject({
   url:cdn+'/mat.webp',thumbnailUrl:cdn+'/mat-small.webp',source:{url:root+'/products/mat',checkedAt:expect.any(String)},
  });
  expect(products.find(p=>p.name==='Trail Top')?.photo).toMatchObject({
   url:root+'/media/top.jpg',thumbnailUrl:root+'/media/top-small.jpg',source:{url:root+'/products/top'},
  });
  expect(products.find(p=>p.name==='Steel Bottle')).toMatchObject({url:root+'/products/bottle'});
  expect(products.find(p=>p.name==='Steel Bottle')?.photo).toBeUndefined();
  expect(source.calls.every(call=>!/(?:\/media\/|\.jpg$|\.webp$|media\.studio-one)/.test(call.url))).toBe(true);
 });
 it('keeps the exact page and variant-labelled image from a listing beyond the detail crawl budget',async()=>{
  const root='https://studio-one.com',path='/products/legacy-slug';
  const media='/api/storefront-media/product/legacy-slug/main?v=abc';
  const earlier=Array.from({length:7},(_,index)=>`<a href="/products/gear-${index}">Training gear ${index}</a>`).join('');
  source.pages.set('/',{body:`<main><p>Our training collection includes sets and one-piece activewear for studio and gym sessions.</p>
   ${earlier}
   <article class="product-card">
    <a href="${path}" aria-label="View Studio Bodysuit">
     <img src="/other.jpg" alt="Trail Bodysuit in Black">
     <img src="/pixel.png" width="1" alt="Studio Bodysuit in Black">
     <img src="${media.replace('main','hidden')}" hidden alt="Studio Bodysuit in Black">
     <img src="/placeholder.svg" data-src="${media}" alt="Studio Bodysuit in Black"
      srcset="/media/bodysuit-small.webp 240w, ${media} 1000w">
    </a>
    <h3><a href="${path}">Studio Bodysuit</a></h3><p>One-piece activewear with mid-thigh shorts.</p>
   </article>
   <a href="/products/unread-link">Unverified Alias</a>
   <article class="product-card">
    <a href="/products/legacy-top"><img src="/other.jpg" alt="Different Top"><h3>Studio Top</h3></a>
   </article>
  </main>`});
  const scan=await extractWebsite(root,{includeCatalog:true});
  const alias={name:'Unverified Alias',category:'',description:'',url:null};
  const products=matchWebsiteProducts([alias],scan.productLinks,scan.source,scan.text,scan.products);
  expect(products.find(product=>product.name==='Studio Bodysuit')).toMatchObject({
   url:root+path,
   photo:{url:root+media,thumbnailUrl:root+'/media/bodysuit-small.webp',source:{url:root+'/',checkedAt:expect.any(String)}},
  });
  expect(products.find(product=>product.name==='Studio Top')).toMatchObject({url:root+'/products/legacy-top'});
  expect(products.find(product=>product.name==='Studio Top')?.photo).toBeUndefined();
  expect(products.find(product=>product.name===alias.name)?.url).toBeNull();
  expect(scan.coverage.pages.filter(page=>page.kind==='product')).toHaveLength(6);
  expect(source.calls.some(call=>call.url===root+path||call.url.startsWith(root+'/api/'))).toBe(false);
 });
 it('keeps public size controls, guide measurements and product-level offers separate',async()=>{
  const root='https://studio-one.com';
  source.pages.set('/robots.txt',{body:'User-agent: *\nDisallow: /products/private'});
  source.pages.set('/',{body:`<main><p>Our shop offers everyday apparel for training and travel. Compare the sizes and colors on each of our product pages.</p>
   <a href="/products/old-item-slug"><h3>Summit Shorts</h3></a>
   <a href="/products/guide-top"><h3>Guide Top</h3></a>
   <article class="product-card"><a href="/products/water-bottle"><h3>Old Jacket</h3><img src="/old-jacket.jpg" alt="Old Jacket"></a></article>
   <a href="/products/missing"><h3>Missing</h3></a><a href="/products/private"><h3>Private</h3></a></main>`});
  source.pages.set('/products/old-item-slug',{body:`<main><h1>Summit Shorts</h1>
   <fieldset><legend>Size: S</legend><button type="button" aria-pressed="true">S</button><button type="button">M</button><button type="button" disabled>L</button><button type="button" hidden>XXL</button></fieldset>
   <fieldset><legend>Color: Blue</legend><button type="button" aria-label="Choose Blue"></button><button type="button" aria-label="Choose Red"></button></fieldset>
   <button type="button">Size chart Find your best fit</button></main>
   <script type="application/ld+json">{"@type":"Product","name":"Summit Shorts","offers":{"@type":"Offer","price":"850","priceCurrency":"PHP","availability":"https://schema.org/InStock"}}</script>`});
  source.pages.set('/products/guide-top',{body:`<main><h1>Guide Top</h1><label for="sizes">Size</label>
   <select id="sizes"><option value="">Select a size</option><option>M</option><option>L</option></select>
   <details><summary>Size guide (cm)</summary><p>Body measurements in centimeters.</p><table>
   <tr><th>Size</th><th>Chest</th></tr><tr><td>M</td><td>88–94</td></tr></table></details></main>`});
  source.pages.set('/products/water-bottle',{body:`<main><h1>Water Bottle</h1><button>Add to cart</button>
   <fieldset><legend>Size</legend><button type="button">750 ml</button></fieldset>
   <fieldset><legend>Size</legend><button type="button">2 L</button></fieldset></main>`});
  const scan=await extractWebsite(root,{includeCatalog:true});
  const products=matchWebsiteProducts([{name:'Old Jacket',description:'',category:'',url:null}],scan.productLinks,scan.source,scan.text,scan.products);
  expect(products.find(product=>product.name==='Summit Shorts')).toMatchObject({
   url:root+'/products/old-item-slug',
   details:{sizes:['S','M','L'],colors:['Blue','Red'],sizeChart:{measurements:null}},
   variants:[{size:null,color:null,price:{amount:850,currency:'PHP'},stock:'in_stock'}],
  });
  expect(products.find(product=>product.name==='Guide Top')?.details?.sizeChart?.measurements)
   .toBe('Size guide (cm)\nBody measurements in centimeters.\nSize | Chest\nM | 88–94');
  expect(products.find(product=>product.name==='Old Jacket')?.url).toBeNull();
  expect(products.find(product=>product.name==='Old Jacket')?.photo).toBeUndefined();
  expect(products.find(product=>product.name==='Water Bottle')).toMatchObject({url:root+'/products/water-bottle',details:{sizes:[]}});
  expect(scan.coverage.pages).toEqual(expect.arrayContaining([
   {url:root+'/products/old-item-slug',kind:'product',status:'read'},
   {url:root+'/products/missing',kind:'product',status:'unavailable'},
   {url:root+'/products/private',kind:'product',status:'blocked'},
  ]));
 });
 it('denies private DNS and unsafe redirects before connecting to their targets',async()=>{
  source.dns=[{family:4,address:'127.0.0.1'}];await expect(extractWebsite('https://studio-one.com')).rejects.toThrow('blocked');expect(source.calls).toHaveLength(0);
  source.dns=[{family:4,address:'8.8.8.8'}];source.pages.set('/',{status:302,headers:{location:'http://169.254.169.254/secret'}});
  await expect(extractWebsite('https://studio-one.com')).rejects.toThrow('public business');expect(source.calls).toHaveLength(2);
 });
 it('respects robots restrictions and never fabricates fallback business facts',async()=>{
  source.pages.set('/robots.txt',{body:'User-agent: *\nDisallow: /'});
  await expect(extractWebsite('https://studio-one.com')).rejects.toThrow('does not permit automated reading');expect(source.calls).toHaveLength(1);
 });
 it('rejects oversized responses and sign-in HTTP errors',async()=>{
  source.pages.set('/',{body:'x'.repeat(750001)});await expect(extractWebsite('https://studio-one.com')).rejects.toThrow('too large');
  source.pages.set('/',{status:403,body:'Sign in'});await expect(extractWebsite('https://studio-one.com')).rejects.toThrow('HTTP 403');
 });
});
