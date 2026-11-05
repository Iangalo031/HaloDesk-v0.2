import {createHash,createHmac} from 'node:crypto';
import {db} from './db';
export class RequestError extends Error {
 constructor(message:string,public status=400,public code='INVALID_REQUEST'){super(message);}
}
export function isSameOrigin(request:Request,requireOrigin=false){
 const origin=request.headers.get('origin');
 if(request.headers.get('sec-fetch-site')==='cross-site')return false;
 return origin===new URL(request.url).origin||(!requireOrigin&&!origin);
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
export async function rateLimit(key:string,limit:number,seconds=3600){
 const sql=db();const rows=await sql`INSERT INTO rate_limits(key,bucket,hits)
  VALUES(${key},to_timestamp(floor(extract(epoch from now())/${seconds})*${seconds}),1)
  ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`;
 if(Number(rows[0].hits)>limit)throw new RequestError('Request limit reached. Please try again later.',429,'RATE_LIMITED');
}
