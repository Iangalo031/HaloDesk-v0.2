import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {channelReadiness} from '@/lib/channels';
import {validMetaSignature,enqueueMetaPayload} from '@/lib/channel-webhook';
import {dispatchChannelWorker} from '@/lib/channel-worker';
import {boundedRequest,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){
 const params=new URL(req.url).searchParams,expected=process.env.META_WEBHOOK_VERIFY_TOKEN||'',actual=params.get('hub.verify_token')||'',challenge=params.get('hub.challenge')||'';
 if(expected.length<32||params.get('hub.mode')!=='subscribe'||!/^\d{1,200}$/.test(challenge)||Buffer.byteLength(expected)!==Buffer.byteLength(actual)||!timingSafeEqual(Buffer.from(expected),Buffer.from(actual)))return new NextResponse('Verification rejected.',{status:403,headers:noStore});
 return new NextResponse(challenge,{headers:{...noStore,'Content-Type':'text/plain'}});
}
export async function POST(req:Request){try{
 if(!channelReadiness().configured)throw new RequestError('Channel messaging is unavailable.',503);
 const bytes=new Uint8Array(await (await boundedRequest(req,256000)).arrayBuffer());
 if(!validMetaSignature(bytes,req.headers.get('x-hub-signature-256')||''))throw new RequestError('Invalid Meta signature.',403);
 let payload:unknown;try{payload=JSON.parse(Buffer.from(bytes).toString('utf8'));}catch{throw new RequestError('Invalid Meta event.');}
 const queued=await enqueueMetaPayload(payload);
 if(queued)await dispatchChannelWorker();
 return NextResponse.json({received:true},{headers:noStore});
}catch(e){return apiError(e);}}
