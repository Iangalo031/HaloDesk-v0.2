import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {db} from '../db';
import {hashToken,RequestError} from '../request-security';
import {facebookConfig,facebookSourceHint} from './config';
import type {OwnerUser} from '../owner-auth';
export const FACEBOOK_FLOW_COOKIE='halodesk_facebook_flow';
export const facebookFlowCookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/api/auth/facebook',maxAge:600};
export type FacebookIntent='login'|'pages'|'link'|'channels';
export async function createFacebookFlow(intent:FacebookIntent,owner:OwnerUser|null,source:unknown,channel?:{businessId:string;provider:'messenger'|'instagram'}){
 const config=facebookConfig();
 if(owner?.force_password_change)throw new RequestError('Complete your owner password setup first.',409,'FACEBOOK_OWNER_UNAVAILABLE');
 if(intent==='link'&&!owner)throw new RequestError('Sign in to your owner account before linking Facebook.',401,'FACEBOOK_OWNER_UNAVAILABLE');
 if(intent==='channels'){
  if(!owner||!channel||process.env.HALODESK_CHANNELS_ENABLED!=='true')throw new RequestError('Sign in before connecting a channel.',401,'FACEBOOK_OWNER_UNAVAILABLE');
  const allowed=await db()`SELECT 1 FROM business_memberships WHERE business_id=${channel.businessId} AND owner_user_id=${owner.id} AND role='owner' AND active=true`;
  if(!allowed.length)throw new RequestError('Workspace access changed.',403,'FACEBOOK_OWNER_UNAVAILABLE');
 }
 const state=randomBytes(32).toString('base64url'),browser=randomBytes(32).toString('base64url'),sql=db();
 await sql`DELETE FROM facebook_oauth_transactions WHERE state_hash IN(SELECT state_hash FROM facebook_oauth_transactions WHERE expires_at<now() LIMIT 100)`;
 await sql`INSERT INTO facebook_oauth_transactions(state_hash,browser_hash,intent,owner_user_id,owner_token_version,source_hint,business_id,channel_provider)
  VALUES(${hashToken(state)},${hashToken(browser)},${intent},${owner?.id||null},${owner?.token_version??null},${facebookSourceHint(source)},${channel?.businessId??null},${channel?.provider??null})`;
 const url=new URL(`https://www.facebook.com/${config.version}/dialog/oauth`);
 for(const [key,value] of Object.entries({client_id:config.appId,redirect_uri:config.redirectUri,response_type:'code',state}))url.searchParams.set(key,value);
 const configId=intent==='channels'?process.env.META_FACEBOOK_CHANNEL_CONFIG_ID:intent==='pages'?config.configId:config.loginConfigId;
 if(configId){url.searchParams.set('config_id',configId);url.searchParams.set('override_default_response_type','true');}
 else url.searchParams.set('scope',intent==='channels'?'public_profile,email,pages_show_list,pages_read_engagement,pages_manage_metadata,'+(channel?.provider==='instagram'?'instagram_basic,instagram_manage_messages':'pages_messaging'):intent==='pages'?'public_profile,email,pages_show_list,pages_read_engagement':'public_profile,email');
 return {url:url.toString(),browser};
}
export async function consumeFacebookFlow(state:string,browser:string){
 if(!/^[\w-]{43}$/.test(state)||!/^[\w-]{43}$/.test(browser))throw new RequestError('Facebook sign-in request expired.',400,'FACEBOOK_FLOW_INVALID');
 const sql=db();const rows=await sql`DELETE FROM facebook_oauth_transactions WHERE state_hash=${hashToken(state)} AND browser_hash=${hashToken(browser)} AND expires_at>now() RETURNING intent,owner_user_id,owner_token_version,source_hint,business_id,channel_provider`;
 if(!rows.length)throw new RequestError('Facebook sign-in request expired or was already used.',400,'FACEBOOK_FLOW_INVALID');
 return rows[0] as {intent:FacebookIntent;owner_user_id:string|null;owner_token_version:number|null;source_hint:string;business_id:string|null;channel_provider:'messenger'|'instagram'|null};
}
export function verifyFacebookSignedRequest(raw:unknown){
 // Revocations must still be processed while new Facebook sign-ins are disabled.
 const appSecret=process.env.META_FACEBOOK_APP_SECRET;
 if(!appSecret||appSecret.length<16)throw new RequestError('Facebook signature verification is not configured.',503,'FACEBOOK_NOT_CONFIGURED');
 if(typeof raw!=='string'||raw.length>16000)throw new RequestError('Invalid Facebook signature.',403);
 const [signature,payload,...extra]=raw.split('.');
 if(!signature||!payload||extra.length||!/^[-\w]+$/.test(signature)||!/^[-\w]+$/.test(payload))throw new RequestError('Invalid Facebook signature.',403);
 const expected=createHmac('sha256',appSecret).update(payload).digest(),actual=Buffer.from(signature,'base64url');
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new RequestError('Invalid Facebook signature.',403);
 let data:any;try{data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));}catch{throw new RequestError('Invalid Facebook signature.',403);}
 if(data.algorithm!=='HMAC-SHA256'||!/^\d{1,40}$/.test(String(data.user_id))||!Number.isFinite(data.issued_at)||data.issued_at>Date.now()/1000+300)throw new RequestError('Invalid Facebook signature.',403);
 return String(data.user_id);
}
