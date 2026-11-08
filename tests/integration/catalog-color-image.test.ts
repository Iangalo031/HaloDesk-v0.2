import {describe,it,expect,vi,beforeEach,beforeAll} from 'vitest';
import {EventEmitter} from 'node:events';
import sharp from 'sharp';

const fixture=vi.hoisted(()=>({
  addresses:[{family:4,address:'8.8.8.8'}],calls:[] as {url:string;options:any}[],
  pages:new Map<string,{status?:number;type?:string;location?:string;encoding?:string;body:Buffer|string}>(),request:null as any,
}));
vi.mock('node:dns/promises',()=>({lookup:async()=>fixture.addresses}));
vi.mock('node:http',()=>({default:{request:(...args:unknown[])=>fixture.request(...args)}}));
vi.mock('node:https',()=>({default:{request:(...args:unknown[])=>fixture.request(...args)}}));
import {readColorImage} from '@/lib/catalog-color-image';
let photo:Buffer;
const url='https://photos.example.org/variant.png';
beforeAll(async()=>{photo=await sharp({create:{width:1200,height:900,channels:3,background:'#eeeeee'}}).png().toBuffer();});
beforeEach(()=>{
  fixture.addresses=[{family:4,address:'8.8.8.8'}];fixture.calls=[];fixture.pages.clear();
  fixture.pages.set('https://photos.example.org/robots.txt',{type:'text/plain',body:'User-agent: *\nAllow: /'});
  fixture.pages.set(url,{type:'image/png',body:photo});
  fixture.request=(address:URL,options:any,callback:any)=>{
    fixture.calls.push({url:address.href,options});
    const req:any=new EventEmitter();
    req.destroy=(error:Error)=>{req.emit('error',error);req.emit('close');};
    req.end=()=>setImmediate(()=>{
      const page=fixture.pages.get(address.href)??{status:404,type:'text/plain',body:''};
      const res:any=new EventEmitter();res.statusCode=page.status??200;
      res.headers={'content-type':page.type??'text/plain',...(page.location?{location:page.location}:{}),...(page.encoding?{'content-encoding':page.encoding}:{})};
      callback(res);res.emit('data',Buffer.isBuffer(page.body)?page.body:Buffer.from(page.body));res.emit('end');req.emit('close');
    });
    return req;
  };
});
describe('bounded product photo input',()=>{
 it('pins checked DNS, reads raster bytes, strips metadata, and resizes before sending inline data',async()=>{
  const image=await readColorImage(url,AbortSignal.timeout(10_000));
  expect(image.hash).toMatch(/^[a-f0-9]{64}$/);expect(image.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
  const prepared=Buffer.from(image.dataUrl.split(',')[1],'base64'),metadata=await sharp(prepared).metadata();
  expect(metadata.width).toBe(768);expect(metadata.height).toBe(576);
  for(const call of fixture.calls){
    expect(call.options.headers.Authorization).toBeUndefined();expect(call.options.headers.Cookie).toBeUndefined();
    let pinned='';call.options.lookup('photos.example.org',{},(_e:unknown,address:string)=>{pinned=address;});expect(pinned).toBe('8.8.8.8');
  }
 });
 it('rejects private DNS before opening any connection',async()=>{
  fixture.addresses=[{family:4,address:'127.0.0.1'}];
  await expect(readColorImage(url,AbortSignal.timeout(10_000))).rejects.toThrow(/blocked/);
  expect(fixture.calls).toHaveLength(0);
 });
 it.each(['https://localhost/a.png','https://127.0.0.1/a.png','http://photos.example.org/a.png','https://user:pass@photos.example.org/a.png'])('rejects a prohibited destination %s',async target=>{
  fixture.pages.set(url,{status:302,location:target,type:'image/png',body:''});
  await expect(readColorImage(url,AbortSignal.timeout(10_000))).rejects.toThrow();
  expect(fixture.calls.some(call=>call.url===target)).toBe(false);
 });
 it('respects image robots rules',async()=>{
  fixture.pages.set('https://photos.example.org/robots.txt',{type:'text/plain',body:'User-agent: *\nDisallow: /variant.png'});
  await expect(readColorImage(url,AbortSignal.timeout(10_000))).rejects.toThrow(/permit/);
  expect(fixture.calls.some(call=>call.url===url)).toBe(false);
 });
 it.each([
  {type:'image/png',body:'<html>not an image</html>'},
  {type:'text/html',body:Buffer.from([137,80,78,71,13,10,26,10,...Array(24).fill(0)])},
  {type:'image/png',encoding:'gzip',body:Buffer.alloc(30)},
  {type:'image/png',body:Buffer.alloc(2_500_001)},
 ])('rejects unsupported, mislabeled, compressed, and oversized responses',async page=>{
  fixture.pages.set(url,page);await expect(readColorImage(url,AbortSignal.timeout(10_000))).rejects.toThrow();
 });
});
