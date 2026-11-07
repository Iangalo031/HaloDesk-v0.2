import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {ownerBusiness} from '@/lib/owner-auth';
import {createWhatsAppSignup,completeWhatsAppSignup,WHATSAPP_FLOW_COOKIE,whatsappCookieOptions} from '@/lib/channels';
import {boundedJson,requireSameOrigin,rateLimit,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 requireSameOrigin(req);const body=await boundedJson(req,8000),access=await ownerBusiness(String(body.slug||''));
 if(!access)throw new RequestError('Sign in and open your own workspace first.',403);
 await rateLimit('whatsapp-signup:'+access.owner.id,20,3600);
 if(body.action==='start'){
  const {browser,...settings}=await createWhatsAppSignup(access.owner,access.business.id);
  const response=NextResponse.json(settings,{headers:noStore});response.cookies.set(WHATSAPP_FLOW_COOKIE,browser,whatsappCookieOptions);return response;
 }
 if(body.action!=='finish')throw new RequestError('Invalid connection step.');
 const clean=(value:unknown)=>typeof value==='string'?value:'';
 const result=await completeWhatsAppSignup(access.owner,access.business.id,(await cookies()).get(WHATSAPP_FLOW_COOKIE)?.value||'',{state:clean(body.state),code:clean(body.code),wabaId:clean(body.wabaId),phoneId:clean(body.phoneId),pin:clean(body.pin),coexistence:body.coexistence===true});
 const response=NextResponse.json({connected:true,...result},{headers:noStore});response.cookies.set(WHATSAPP_FLOW_COOKIE,'',{...whatsappCookieOptions,maxAge:0});return response;
}catch(e){return apiError(e);}}
