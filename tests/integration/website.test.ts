import {beforeEach,describe,it,expect,vi} from 'vitest';
import {EventEmitter} from 'node:events';
const source=vi.hoisted(()=>({dns:[] as any[],pages:new Map<string,any>(),calls:[] as any[],request:null as any}));
vi.mock('node:dns/promises',()=>({lookup:async()=>source.dns}));
vi.mock('node:http',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:any[])=>source.request(...args)}}));
import {extractWebsite} from '@/lib/website-extract';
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
