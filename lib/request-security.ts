import {createHash,createHmac} from 'node:crypto';
import {db} from './db';
export class RequestError extends Error {
 constructor(message:string,public status=400,public code='INVALID_REQUEST'){super(message);}
}
type RateLimitNotice={message?:string;code?:string};
export class RateLimitError extends RequestError {
 constructor(public retryAfterSeconds:number,{message='Request limit reached.',code='RATE_LIMITED'}:RateLimitNotice={}){
  const minutes=Math.ceil(retryAfterSeconds/60);
  const hours=Math.floor(minutes/60),remainder=minutes%60;
  const wait=[
   hours?hours+' '+(hours===1?'hour':'hours'):'',
   remainder?remainder+' '+(remainder===1?'minute':'minutes'):'',
  ].filter(Boolean).join(' ');
  super(message+' Try again in '+wait+'.',429,code);
 }
}
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isSameOrigin(request:Request,requireOrigin=false){
 const origin = request.headers.get('origin');
 const site = request.headers.get('sec-fetch-site');
 if (site === 'cross-site') return false;
 if (!origin) return !requireOrigin;

 const target = new URL(request.url);
 if (origin === target.origin) return true;
 // A proxy or Next's bind address may differ from the public origin.
 // Require the browser's same-origin assertion and a server-controlled origin.
 if (site !== 'same-origin') return false;
 try {
  const configured = new URL(process.env.HALODESK_BASE_URL || '');
  if (configured.protocol === 'https:' && configured.pathname === '/' &&
      !configured.username && !configured.password && !configured.search && !configured.hash &&
      configured.origin === origin) return true;
 } catch {
  // The direct match and local development paths work without deployment config.
 }

 if (process.env.NODE_ENV === 'production' || target.protocol !== 'http:' || !loopbackHosts.has(target.hostname)) return false;
 try {
  const local = new URL(origin);
  return origin === local.origin && local.protocol === target.protocol &&
    local.port === target.port && loopbackHosts.has(local.hostname);
 } catch {
  return false;
 }
}
export function requireSameOrigin(request:Request){
 if(!isSameOrigin(request,true))throw new RequestError('Please use HaloDesk from this website.',403,'INVALID_ORIGIN');
}
export async function boundedRequest(request:Request,maxBytes:number):Promise<Request>{
 const stated=Number(request.headers.get('content-length')||0);
 if(stated>maxBytes)throw new RequestError('Request is too large.',413);
 if(!request.body)throw new RequestError('Request body is required.');
 const reader=request.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
  if(size>maxBytes){await reader.cancel();throw new RequestError('Request is too large.',413);}chunks.push(value);
 }}finally{reader.releaseLock();}
 const bytes=Buffer.concat(chunks);
 return new Request(request.url,{method:request.method,headers:request.headers,body:bytes});
}
export async function boundedJson(request:Request,maxBytes=32_000):Promise<Record<string,any>>{
 try{const body=await (await boundedRequest(request,maxBytes)).json();
  if(!body||typeof body!=='object'||Array.isArray(body))throw new RequestError('Expected a JSON object.');return body;
 }catch(e){if(e instanceof RequestError)throw e;throw new RequestError('Invalid JSON request.');}
}
export function sourceKey(request:Request){
 // Only trust a header when the operator's ingress overwrites it. No arbitrary X-Forwarded-For.
 const proxy=process.env.HALODESK_TRUST_PROXY;
 const ip=proxy==='netlify'?request.headers.get('x-nf-client-connection-ip'):proxy==='cloudflare'?request.headers.get('cf-connecting-ip'):null;
 const secret=process.env.ADMIN_SESSION_SECRET;
 if(!secret||secret.length<32)throw new RequestError('Server security configuration is incomplete.',503,'NOT_CONFIGURED');
 return createHmac('sha256',secret).update(ip||'shared-unknown-source').digest('hex');
}
export function hashToken(token:string){return createHash('sha256').update(token).digest('hex');}
export async function rateLimit(key:string,limit:number,seconds=3600,notice?:RateLimitNotice){
 const sql=db();
 const max=Math.floor(limit);
 const [result]=await sql`WITH active_bucket AS (
   SELECT to_timestamp(floor(extract(epoch from now())/${seconds})*${seconds}) AS bucket
  ), reservation AS (
   INSERT INTO rate_limits(key,bucket,hits)
   SELECT ${key},bucket,1 FROM active_bucket WHERE ${max}::numeric>0
   ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 WHERE rate_limits.hits<${max}
   RETURNING hits
  )
  SELECT EXISTS(SELECT 1 FROM reservation) AS allowed,
   greatest(1,ceil(extract(epoch from bucket + ${seconds}::integer * interval '1 second' - now()))) AS retry_after
  FROM active_bucket`;
 if(!result.allowed)throw new RateLimitError(Number(result.retry_after),notice);
}
