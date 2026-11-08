import https from 'node:https';
import type {IncomingHttpHeaders} from 'node:http';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {resolvePinnedIPv4, websiteRobots} from './website-extract';
import {validatePublicWebsiteUrl} from './website-safety';
import {productPhotoUrl} from './product-media';

const maxBytes=2_500_000;
const timeoutMs=9_000;

export function colorImageMime(bytes: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (bytes.length<20) return null;
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff) return 'image/jpeg';
  if (bytes.subarray(0,4).toString('ascii')==='RIFF'&&bytes.subarray(8,12).toString('ascii')==='WEBP') return 'image/webp';
  return null;
}

/** Download public raster bytes ourselves. The AI never follows a model/site-authored URL. */
export async function readColorImage(raw: string, signal: AbortSignal) {
  const robots=websiteRobots(signal);
  async function read(value: string, redirects=0): Promise<Buffer> {
    const normalized=productPhotoUrl(value);
    if (!normalized) throw new Error('A public HTTPS product photo is required.');
    const url=validatePublicWebsiteUrl(normalized);
    await robots.permitted(url);
    const ip=await resolvePinnedIPv4(url.hostname);
    if (signal.aborted) throw new Error('Color scan interrupted.');
    const result=await new Promise<{code:number;headers:IncomingHttpHeaders;bytes:Buffer}>((resolve,reject)=>{
      const req=https.request(url,{
        method:'GET',agent:false,timeout:timeoutMs,signal,family:4,
        lookup:(_host,_options,callback)=>callback(null,ip,4),
        headers:{'User-Agent':'HaloDesk-Business-Importer/0.9.11','Accept':'image/png,image/jpeg,image/webp',
          'Accept-Encoding':'identity','Connection':'close'},
      },res=>{
        const chunks:Buffer[]=[];let size=0,failed=false;
        res.on('data',(chunk:Buffer)=>{
          size+=chunk.length;
          if (size>maxBytes) {failed=true;req.destroy(new Error('Product photo is too large.'));return;}
          chunks.push(chunk);
        });
        res.on('error',reject);
        res.on('aborted',()=>reject(new Error('Product photo was interrupted.')));
        res.on('end',()=>{if(!failed)resolve({code:res.statusCode??0,headers:res.headers,bytes:Buffer.concat(chunks)});});
      });
      const deadline=setTimeout(()=>req.destroy(new Error('Product photo timed out.')),timeoutMs);
      req.on('close',()=>clearTimeout(deadline));
      req.on('error',reject);
      req.on('timeout',()=>req.destroy(new Error('Product photo timed out.')));
      req.end();
    });
    if ([301,302,303,307,308].includes(result.code)) {
      if (redirects>=2||!result.headers.location) throw new Error('Too many product photo redirects.');
      return read(new URL(result.headers.location,url).href,redirects+1);
    }
    if (result.code!==200||result.headers['content-encoding']&&result.headers['content-encoding']!=='identity') {
      throw new Error('Product photo unavailable.');
    }
    const mime=colorImageMime(result.bytes);
    const type=String(result.headers['content-type']??'').toLowerCase().split(';')[0].trim();
    if (!mime||type!==mime) throw new Error('Product photo is not a supported raster image.');
    return result.bytes;
  }
  const bytes=await read(raw);
  const prepared=await sharp(bytes,{limitInputPixels:24_000_000,animated:false}).rotate()
    .resize({width:768,height:768,fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer();
  if(signal.aborted) throw new Error('Color scan interrupted.');
  return {hash:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,
    dataUrl:`data:image/jpeg;base64,${prepared.toString('base64')}`};
}
