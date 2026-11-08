import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {EventEmitter} from 'node:events';

const fixture=vi.hoisted(()=>({
  addresses:[{family:4,address:'8.8.8.8'}],calls:[] as string[],
  hostAddresses:new Map<string,{family:number;address:string}[]>(),
  pages:new Map<string,{status?:number;location?:string;body?:string;type?:string;errorCode?:string}>(),request:null as any,
}));
vi.mock('node:dns/promises',()=>({lookup:async(host:string)=>fixture.hostAddresses.get(host)??fixture.addresses}));
vi.mock('node:http',()=>({default:{request:(...args:unknown[])=>fixture.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:unknown[])=>fixture.request(...args)}}));
import {websiteRobots,requestPage} from '@/lib/website-extract';
import {createSyncCrawler} from '@/lib/business-sync-crawl';
import {sameBusinessWebsite} from '@/lib/website-safety';
import {websiteReadFailure} from '@/lib/website-errors';

const apex='https://shop.example.org',www='https://www.shop.example.org';
beforeEach(()=>{
  fixture.addresses=[{family:4,address:'8.8.8.8'}];fixture.calls=[];fixture.pages.clear();
  fixture.hostAddresses.clear();
  vi.spyOn(console,'error').mockImplementation(()=>{});
  fixture.request=(url:URL,_options:unknown,callback:any)=>{
    fixture.calls.push(url.href);const req:any=new EventEmitter();
    req.destroy=(error:Error)=>{req.emit('error',error);req.emit('close');};
    req.end=()=>setImmediate(()=>{
      const page=fixture.pages.get(url.href)??{status:404,body:''};
      if(page.errorCode){req.destroy(Object.assign(new Error('private raw diagnostic'),{code:page.errorCode}));return;}
      const response:any=new EventEmitter();response.statusCode=page.status??200;
      response.headers={'content-type':page.type??'text/html',...(page.location?{location:page.location}:{})};
      callback(response);response.emit('data',Buffer.from(page.body??''));response.emit('end');req.emit('close');
    });return req;
  };
});
afterEach(()=>vi.restoreAllMocks());

describe('canonical business website redirects',()=>{
 it.each([
  [www,apex,true],[apex,www,true],['http://shop.example.org',www,true],
  [apex,'http://www.shop.example.org',false],[apex,'https://api.shop.example.org',false],
  [apex,'https://shop.example.org.evil.net',false],[apex,'https://another-shop.org',false],
  [apex,'https://user:password@www.shop.example.org',false],[apex,'https://www.shop.example.org:444',false],
 ])('checks %s to %s without broadening allowed hosts',(from,to,expected)=>{
  expect(sameBusinessWebsite(new URL(from),new URL(to))).toBe(expected);
 });
 it.each([[www,apex],[apex,www]])('reads redirected robots and the canonical homepage from %s',async(start,final)=>{
  fixture.pages.set(start+'/robots.txt',{status:301,location:final+'/robots.txt'});
  fixture.pages.set(final+'/robots.txt',{body:'User-agent: *\nAllow: /\nDisallow: /private/'});
  fixture.pages.set(start+'/',{status:301,location:final+'/'});
  fixture.pages.set(final+'/',{body:'<main><h1>Studio Apparel</h1><p>Training apparel and everyday layers.</p><article class="product-card"><a href="/products/set"><h3>Studio Set</h3></a></article></main>'});
  const result=await createSyncCrawler(start+'/',AbortSignal.timeout(10_000)).read({url:start+'/',kind:'home',priority:100,attempts:0});
  expect(result.status).toBe('read');expect(result.business_page?.url).toBe(final+'/');
  expect(result.links).toContainEqual(expect.objectContaining({url:final+'/products/set',kind:'product'}));
  const robots=websiteRobots(AbortSignal.timeout(10_000));
  await expect(robots.permitted(new URL(start+'/private/'))).rejects.toThrow(/permit/);
 });
 it.each(['https://another-shop.org/robots.txt','https://api.shop.example.org/robots.txt','http://www.shop.example.org/robots.txt'])('rejects an unrelated, subdomain, or insecure robots redirect: %s',async location=>{
  fixture.pages.set(apex+'/robots.txt',{status:302,location});
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(apex+'/'))).rejects.toMatchObject({code:'ROBOTS_REDIRECT'});
  expect(fixture.calls).toEqual([apex+'/robots.txt']);
 });
 it('does not downgrade after upgrading an HTTP robots URL',async()=>{
  fixture.pages.set('http://shop.example.org/robots.txt',{status:301,location:apex+'/robots.txt'});
  fixture.pages.set(apex+'/robots.txt',{status:301,location:'http://www.shop.example.org/robots.txt'});
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL('http://shop.example.org/'))).rejects.toMatchObject({code:'ROBOTS_REDIRECT'});
  expect(fixture.calls).not.toContain('http://www.shop.example.org/robots.txt');
 });
 it('blocks private DNS and keeps the redirect loop bound',async()=>{
  fixture.addresses=[{family:4,address:'127.0.0.1'}];
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(apex+'/'))).rejects.toMatchObject({code:'PRIVATE_ADDRESS'});
  expect(fixture.calls).toHaveLength(0);
  fixture.addresses=[{family:4,address:'8.8.8.8'}];
  fixture.pages.set(apex+'/robots.txt',{status:301,location:www+'/robots.txt'});
  fixture.pages.set(www+'/robots.txt',{status:301,location:apex+'/robots.txt'});
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(apex+'/'))).rejects.toMatchObject({code:'REDIRECT_LIMIT'});
  expect(fixture.calls).toHaveLength(4);
 });
 it('re-resolves an allowed canonical alias and blocks a private destination before connecting',async()=>{
  fixture.pages.set(www+'/robots.txt',{status:301,location:apex+'/robots.txt'});
  fixture.hostAddresses.set('shop.example.org',[{family:4,address:'169.254.169.254'}]);
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(www+'/'))).rejects.toMatchObject({code:'PRIVATE_ADDRESS'});
  expect(fixture.calls).toEqual([www+'/robots.txt']);
 });
 it('keeps a missing robots file permissive, while respecting explicitly blocked paths',async()=>{
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(apex+'/'))).resolves.toBeUndefined();
  fixture.pages.set(apex+'/robots.txt',{body:'User-agent: *\nDisallow: /'});
  await expect(websiteRobots(AbortSignal.timeout(10_000)).permitted(new URL(apex+'/'))).rejects.toThrow(/permit/);
 });
 it('gives a safe actionable failure and a reference without leaking the raw error',async()=>{
  fixture.pages.set(apex+'/robots.txt',{body:'User-agent: *\nAllow: /'});
  fixture.pages.set(apex+'/',{errorCode:'ECONNRESET'});
  const result=await createSyncCrawler(apex+'/',AbortSignal.timeout(10_000)).read({url:apex+'/',kind:'home',priority:100,attempts:1});
  expect(result.status).toBe('unavailable');expect(result.error).toMatch(/could not connect.*Reference: [a-f0-9]{16}/);
  const logged=String(vi.mocked(console.error).mock.calls[0][0]);
  expect(logged).toContain('NETWORK_ERROR');expect(logged).toContain('"stage":"fetch"');expect(logged).not.toContain('private raw');
 });
 it.each(['ENOTFOUND','EAI_AGAIN','CERT_HAS_EXPIRED','ERR_TLS_CERT_ALTNAME_INVALID'])('classifies %s without returning the raw message',code=>{
  const result=websiteReadFailure(Object.assign(new Error('token=private-value'),{code}));
  expect(result.code).not.toBe('UNEXPECTED');expect(result.message).not.toContain('private-value');
 });
 it('reports non-HTML and oversized content with distinct safe errors',async()=>{
  fixture.pages.set(apex+'/',{body:'not html',type:'application/json'});
  await expect(requestPage(new URL(apex+'/'))).rejects.toMatchObject({code:'INVALID_CONTENT'});
  fixture.pages.set(apex+'/',{body:'x'.repeat(750001)});
  await expect(requestPage(new URL(apex+'/'))).rejects.toMatchObject({code:'PAGE_TOO_LARGE'});
 });
});
