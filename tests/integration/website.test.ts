import {beforeEach,describe,it,expect,vi} from 'vitest';
import {EventEmitter} from 'node:events';
const source=vi.hoisted(()=>({dns:[] as any[],pages:new Map<string,any>(),calls:[] as any[],request:null as any}));
vi.mock('node:dns/promises',()=>({lookup:async()=>source.dns}));
vi.mock('node:http',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
import {extractWebsite} from '@/lib/website-extract';
import {matchWebsiteProducts} from '@/lib/preview-catalog';
import {websiteProductData} from '@/lib/website-products';
beforeEach(()=>{
 source.dns=[{family:4,address:'8.8.8.8'}];source.calls=[];source.pages=new Map();
 source.request=(url:URL,options:any,callback:any)=>{
  source.calls.push({url:url.toString(),options});const req:any=new EventEmitter();req.destroy=(error:any)=>{req.emit('error',error);req.emit('close');};
  req.end=()=>setImmediate(()=>{const page=source.pages.get(url.pathname)||{status:404,body:''};const response:any=new EventEmitter();response.statusCode=page.status||200;response.headers={'content-type':'text/html',...page.headers};callback(response);response.emit('data',Buffer.from(page.body||''));response.emit('end');req.emit('close');});return req;
 };
 source.pages.set('/robots.txt',{status:200,body:'User-agent: *\nAllow: /'});
});
describe('public crawler with controlled HTTP/DNS',()=>{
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
