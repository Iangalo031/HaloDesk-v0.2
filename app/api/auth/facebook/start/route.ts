import {NextResponse} from 'next/server';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import {boundedRequest,requireSameOrigin,rateLimit,sourceKey,RequestError} from '@/lib/request-security';
import {facebookConfig} from '@/lib/facebook/config';
import {createFacebookFlow,FACEBOOK_FLOW_COOKIE,facebookFlowCookieOptions,type FacebookIntent} from '@/lib/facebook/oauth';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){
 try{
  requireSameOrigin(req);const config=facebookConfig();
  if(new URL(req.url).origin!==config.origin)throw new RequestError('Use the configured HaloDesk domain.',403,'INVALID_ORIGIN');
  await rateLimit('facebook-start:'+sourceKey(req),20);await rateLimit('facebook-start-global',200);
  const bounded=await boundedRequest(req,8000),form=await bounded.formData();
  const intent=String(form.get('intent')||'login');
  if(!['login','pages','link','channels'].includes(intent))throw new RequestError('Invalid connection request.');
  let channel:{businessId:string;provider:'messenger'|'instagram'}|undefined;
  if(intent==='channels'){
   const provider=String(form.get('provider')||''),access=await ownerBusiness(String(form.get('slug')||''));
   if(!access||!['messenger','instagram'].includes(provider))throw new RequestError('Open your own workspace to connect this channel.',403,'FACEBOOK_OWNER_UNAVAILABLE');
   channel={businessId:access.business.id,provider:provider as 'messenger'|'instagram'};
  }
  const flow=await createFacebookFlow(intent as FacebookIntent,await getOwner(),form.get('source'),channel);
  const response=NextResponse.redirect(flow.url,303);response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');response.cookies.set(FACEBOOK_FLOW_COOKIE,flow.browser,facebookFlowCookieOptions);return response;
 }catch(e){
  if(e instanceof RequestError&&e.code==='INVALID_ORIGIN')return NextResponse.json({error:e.message},{status:403});
  const error=e instanceof RequestError&&e.code==='FACEBOOK_NOT_CONFIGURED'?'setup':e instanceof RequestError&&e.code==='FACEBOOK_OWNER_UNAVAILABLE'?'account':'unavailable';
  const response=NextResponse.redirect(new URL('/connect/facebook?error='+error,req.url),303);response.headers.set('Cache-Control','no-store');response.cookies.set(FACEBOOK_FLOW_COOKIE,'',{...facebookFlowCookieOptions,maxAge:0});return response;
 }
}
