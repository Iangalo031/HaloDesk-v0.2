import {NextResponse} from 'next/server';
import {randomBytes} from 'node:crypto';
import {cookies} from 'next/headers';
import {OWNER_COOKIE,ownerCookieOptions,makeOwnerToken} from '@/lib/owner-auth';
import {RequestError} from '@/lib/request-security';
import {facebookConfig} from '@/lib/facebook/config';
import {consumeFacebookFlow,FACEBOOK_FLOW_COOKIE,facebookFlowCookieOptions} from '@/lib/facebook/oauth';
import {exchangeFacebookCode,verifiedFacebookProfile} from '@/lib/facebook/graph';
import {resolveFacebookOwner,storeFacebookPageAccess} from '@/lib/facebook/accounts';
import {db} from '@/lib/db';
export const runtime='nodejs';export const dynamic='force-dynamic';
function finish(response:NextResponse){response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');response.cookies.set(FACEBOOK_FLOW_COOKIE,'',{...facebookFlowCookieOptions,maxAge:0});return response;}
export async function GET(req:Request){
 let origin=new URL(req.url).origin;
 try{
  const config=facebookConfig();origin=config.origin;
  // The provider code is exchanged using the fixed public redirect URI. The
  // host-only browser cookie and single-use state below bind the callback to
  // its initiating browser even when the adapter rewrites req.url internally.
  const url=new URL(req.url),browser=(await cookies()).get(FACEBOOK_FLOW_COOKIE)?.value||'';
  const flow=await consumeFacebookFlow(url.searchParams.get('state')||'',browser);
  if(url.searchParams.has('error'))return finish(NextResponse.redirect(new URL('/connect/facebook?error=denied',origin),303));
  const code=url.searchParams.get('code')||'';
  if(!code||code.length>4096)throw new RequestError('Invalid Facebook callback.',400,'FACEBOOK_FLOW_INVALID');
  let channelPath='';
  if(flow.intent==='channels'){
   if(!flow.owner_user_id||!flow.business_id||!flow.channel_provider||process.env.HALODESK_CHANNELS_ENABLED!=='true')throw new RequestError('Channel request expired.',403,'FACEBOOK_OWNER_UNAVAILABLE');
   const rows=await db()`SELECT b.slug FROM businesses b JOIN business_memberships m ON m.business_id=b.id JOIN owner_users u ON u.id=m.owner_user_id
     WHERE b.id=${flow.business_id} AND m.owner_user_id=${flow.owner_user_id} AND m.role='owner' AND m.active=true AND u.active=true AND u.token_version=${flow.owner_token_version}`;
   if(!rows.length)throw new RequestError('Workspace access changed.',403,'FACEBOOK_OWNER_UNAVAILABLE');
   channelPath='/owner/'+rows[0].slug+'/channels';
  }
  const token=await exchangeFacebookCode(code,flow.intent==='pages'||flow.intent==='channels'),profile=await verifiedFacebookProfile(token);
  const linked=await resolveFacebookOwner(profile,flow.owner_user_id?{id:flow.owner_user_id,version:Number(flow.owner_token_version)}:null);
  let path=linked.owner.force_password_change?'/owner/change-password':flow.intent==='login'?'/owner':'/owner/facebook';
  if(channelPath)path=channelPath;
  if((flow.intent==='pages'||flow.intent==='channels')&&!linked.owner.force_password_change){
   try{const result=await storeFacebookPageAccess(linked.owner,linked.identityId,profile,token);if(result.partial)path+='?partial=1';}
   catch(e){if(e instanceof RequestError&&['FACEBOOK_PERMISSION_REQUIRED','FACEBOOK_RECONNECT_REQUIRED'].includes(e.code))path+='?error=permissions';else throw e;}
  }
  if(channelPath&&!path.includes('?error='))path+=(path.includes('?')?'&':'?')+'authorized='+flow.channel_provider;
  // Establish a HaloDesk document before navigating again. Strict owner cookies
  // otherwise may be omitted throughout a redirect chain initiated on facebook.com.
  const nonce=randomBytes(18).toString('base64');
  const response=new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Signing in to HaloDesk</title></head><body><p>Facebook sign-in verified. Opening your HaloDesk owner account…</p><a href="${path}">Continue to HaloDesk</a><script nonce="${nonce}">history.replaceState(null,'','/connect/facebook?connected=1');location.replace(${JSON.stringify(path)});</script></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`}});
  response.cookies.set(OWNER_COOKIE,await makeOwnerToken(linked.owner),ownerCookieOptions);return finish(response);
 }catch(e){
  const code=e instanceof RequestError?e.code:'';
  const error=code==='FACEBOOK_NOT_CONFIGURED'?'setup':code==='FACEBOOK_FLOW_INVALID'?'expired':code==='FACEBOOK_LINK_REQUIRED'?'link_required':code==='FACEBOOK_ACCOUNT_CONFLICT'?'conflict':code==='FACEBOOK_OWNER_UNAVAILABLE'?'account':'unavailable';
  return finish(NextResponse.redirect(new URL('/connect/facebook?error='+error,origin),303));
 }
}
