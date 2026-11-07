import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {ownerBusiness} from '@/lib/owner-auth';
import {channelStatus,requireChannels,facebookChannelAssets,connectFacebookChannel,numericAsset} from '@/lib/channels';
import {boundedJson,rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function access(slug:string){const result=await ownerBusiness(slug);if(!result)throw new RequestError('Open a workspace you own.',403);return result;}
export async function GET(req:Request){try{
 const url=new URL(req.url),a=await access(url.searchParams.get('slug')||'');
 if(url.searchParams.get('action')==='assets'){
  const provider=url.searchParams.get('provider');if(provider!=='messenger'&&provider!=='instagram')throw new RequestError('Choose Messenger or Instagram.');
  await rateLimit('channel-assets:'+a.owner.id,60,3600);
  return NextResponse.json({assets:await facebookChannelAssets(a.owner.id,provider)},{headers:noStore});
 }
 return NextResponse.json(await channelStatus(a.business.id),{headers:noStore});
}catch(e){return apiError(e);}}
export async function POST(req:Request){try{
 requireSameOrigin(req);requireChannels();const body=await boundedJson(req,4000),a=await access(String(body.slug||''));
 if((body.provider!=='messenger'&&body.provider!=='instagram')||!numericAsset(body.pageId))throw new RequestError('Choose an authorized account.');
 await rateLimit('channel-connect:'+a.owner.id,20,3600);
 const result=await connectFacebookChannel(a.owner,a.business.id,body.provider,body.pageId);
 return NextResponse.json({connected:true,...result},{headers:noStore});
}catch(e){return apiError(e);}}
export async function PATCH(req:Request){try{
 requireSameOrigin(req);requireChannels();const body=await boundedJson(req,4000),a=await access(String(body.slug||'')),sql=db();
 if(typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id)||typeof body.enabled!=='boolean')throw new RequestError('Choose a channel and reply setting.');
 if(body.enabled){
  if(body.reviewed!==true)throw new RequestError('Review your business information and test the chatbot before enabling replies.',409);
  const [known]=await sql`SELECT 1 WHERE EXISTS(SELECT 1 FROM import_jobs WHERE business_id=${a.business.id} AND status='applied') OR EXISTS(SELECT 1 FROM services WHERE business_id=${a.business.id} AND active=true) OR EXISTS(SELECT 1 FROM business_faqs WHERE business_id=${a.business.id}) OR EXISTS(SELECT 1 FROM business_sync_runs WHERE business_id=${a.business.id} AND status='published')`;
  if(!known&&!a.business.description.trim())throw new RequestError('Add and review your business information in Business Brain first.',409);
 }
 const rows=await sql`UPDATE business_channels SET auto_reply=${body.enabled} WHERE business_id=${a.business.id} AND id=${body.id} AND (NOT ${body.enabled} OR subscribed=true AND expires_at>now()) RETURNING id`;
 if(!rows.length)throw new RequestError('Channel missing or expired. Reconnect it first.',409);
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
export async function DELETE(req:Request){try{
 requireSameOrigin(req);const body=await boundedJson(req,4000),a=await access(String(body.slug||''));
 if(typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id))throw new RequestError('Choose a channel.');
 await db()`DELETE FROM business_channels WHERE business_id=${a.business.id} AND id=${body.id}`;
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
