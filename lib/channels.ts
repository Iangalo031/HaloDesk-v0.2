import {randomBytes} from 'node:crypto';
import {db} from './db';
import type {OwnerUser} from './owner-auth';
import {graph} from './facebook/graph';
import {facebookReadiness,facebookConfig} from './facebook/config';
import {sealFacebookToken,openFacebookToken} from './facebook/token-crypto';
import {hashToken,RequestError} from './request-security';

export type ChannelProvider='messenger'|'instagram'|'whatsapp';
export const channelProviders:ChannelProvider[]=['messenger','instagram','whatsapp'];
export const numericAsset=(value:unknown):value is string=>typeof value==='string'&&/^\d{1,40}$/.test(value);
export const channelTokenContext=(businessId:string,provider:ChannelProvider,id:string)=>`channel:${businessId}:${provider}:${id}`;
export const channelsEnabled=()=>process.env.HALODESK_CHANNELS_ENABLED==='true';
export function channelReadiness(){
 const configured=channelsEnabled()&&facebookReadiness().ready&&(process.env.META_WEBHOOK_VERIFY_TOKEN||'').length>=32&&(process.env.REMINDER_CRON_SECRET||'').length>=32;
 return {configured,messenger:configured,instagram:configured,whatsapp:configured&&numericAsset(process.env.META_WHATSAPP_CONFIG_ID)};
}
export function requireChannels(){if(!channelReadiness().configured)throw new RequestError('Channel connections need setup by the HaloDesk administrator.',503,'CHANNEL_SETUP_REQUIRED');}

export async function facebookChannelAssets(ownerId:string,provider:'messenger'|'instagram'){
 requireChannels();const sql=db();
 const [connection]=await sql`SELECT c.scopes FROM owner_facebook_connections c JOIN owner_oauth_identities i ON i.id=c.identity_id
   WHERE c.owner_user_id=${ownerId} AND c.expires_at>now() AND i.revoked_at IS NULL`;
 const scopes=['pages_show_list','pages_read_engagement','pages_manage_metadata',...(provider==='instagram'?['instagram_basic','instagram_manage_messages']:['pages_messaging'])];
 if(!connection||!scopes.every(scope=>connection.scopes.includes(scope)))throw new RequestError('Authorize this channel with Meta before choosing an account.',409,'CHANNEL_AUTHORIZE_REQUIRED');
 // Assets stay owner-scoped; no tokens, arbitrary IDs, or provider paging URLs reach the browser.
 const pages=await sql`SELECT p.page_id,p.name FROM owner_facebook_pages p WHERE p.owner_user_id=${ownerId} AND p.expires_at>now() ORDER BY p.name LIMIT 250`;
 return pages.map(p=>({id:String(p.page_id),name:String(p.name)}));
}

export async function connectFacebookChannel(owner:OwnerUser,businessId:string,provider:'messenger'|'instagram',pageId:string){
 const available=await facebookChannelAssets(owner.id,provider);
 if(!available.some(page=>page.id===pageId))throw new RequestError('Choose a Page authorized by your own Meta account.',403);
 const [page]=await db()`SELECT p.*,i.provider_subject FROM owner_facebook_pages p JOIN owner_oauth_identities i ON i.owner_user_id=p.owner_user_id
  WHERE p.owner_user_id=${owner.id} AND p.page_id=${pageId} AND p.expires_at>now() AND i.provider='facebook' AND i.revoked_at IS NULL`;
 if(!page)throw new RequestError('Reconnect Meta to refresh access.',409);
 const token=openFacebookToken(page.page_token_encrypted,owner.id+':page:'+pageId);
 const verified=await graph(pageId,token,{fields:provider==='instagram'?'id,name,instagram_business_account{id,username,name}':'id,name'});
 if(String(verified.id)!==pageId)throw new RequestError('Meta returned a different account.',403);
 const account=provider==='instagram'?verified.instagram_business_account:verified;
 if(!numericAsset(String(account?.id||'')))throw new RequestError('Link an Instagram professional account to this Facebook Page, then reconnect.',422,'INSTAGRAM_LINK_REQUIRED');
 const id=String(account.id),name=String(account.username||account.name||page.name).slice(0,200);
 await assertAssetAvailable(businessId,provider,id);
 const subscribed=await graph(pageId+'/subscribed_apps',token,{},new URLSearchParams({subscribed_fields:'messages,messaging_postbacks'}));
 if(subscribed.success!==true)throw new RequestError('Meta did not confirm the message subscription. Try connecting again.',422);
 await saveChannel(owner,businessId,provider,id,pageId,name,token,new Date(page.expires_at),page.provider_subject);
 return {id,name};
}

async function assertAssetAvailable(businessId:string,provider:ChannelProvider,id:string){
 const rows=await db()`SELECT 1 FROM business_channels WHERE provider=${provider} AND external_id=${id} AND business_id<>${businessId}`;
 if(rows.length)throw new RequestError('This account is connected to another workspace. Disconnect it there before moving it.',409,'CHANNEL_IN_USE');
}
async function saveChannel(owner:OwnerUser,businessId:string,provider:ChannelProvider,id:string,parent:string,name:string,token:string,expiry:Date,subject:string){
 const encrypted=sealFacebookToken(token,channelTokenContext(businessId,provider,id));
 const rows=await db()`INSERT INTO business_channels(business_id,provider,external_id,parent_id,display_name,token_encrypted,expires_at,connected_owner_id,meta_subject,subscribed)
   SELECT ${businessId},${provider},${id},${parent},${name},${encrypted},${expiry.toISOString()},u.id,${subject},true
   FROM owner_users u JOIN business_memberships m ON m.owner_user_id=u.id WHERE u.id=${owner.id} AND u.active=true
    AND u.token_version=${owner.token_version} AND u.force_password_change=false AND m.business_id=${businessId} AND m.role='owner' AND m.active=true
   ON CONFLICT(provider,external_id) DO UPDATE SET parent_id=EXCLUDED.parent_id,display_name=EXCLUDED.display_name,token_encrypted=EXCLUDED.token_encrypted,
    expires_at=EXCLUDED.expires_at,connected_owner_id=EXCLUDED.connected_owner_id,meta_subject=EXCLUDED.meta_subject,subscribed=true,auto_reply=false,connected_at=now()
    WHERE business_channels.business_id=EXCLUDED.business_id RETURNING id`;
 if(!rows.length)throw new RequestError('Account ownership or workspace access changed. Reconnect from your workspace.',409);
}

export const WHATSAPP_FLOW_COOKIE='halodesk_whatsapp_flow';
export const whatsappCookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/api/owner/channels/whatsapp',maxAge:600};
export async function createWhatsAppSignup(owner:OwnerUser,businessId:string){
 requireChannels();if(!channelReadiness().whatsapp)throw new RequestError('WhatsApp Embedded Signup needs server setup.',503);
 const state=randomBytes(32).toString('base64url'),browser=randomBytes(32).toString('base64url'),sql=db();
 await sql`DELETE FROM channel_signup_transactions WHERE state_hash IN(SELECT state_hash FROM channel_signup_transactions WHERE expires_at<now() LIMIT 100)`;
 await sql`INSERT INTO channel_signup_transactions(state_hash,browser_hash,owner_user_id,owner_token_version,business_id) VALUES(${hashToken(state)},${hashToken(browser)},${owner.id},${owner.token_version},${businessId})`;
 const config=facebookConfig();return {state,browser,appId:config.appId,version:config.version,configId:process.env.META_WHATSAPP_CONFIG_ID!};
}
export async function completeWhatsAppSignup(owner:OwnerUser,businessId:string,browser:string,input:{state:string;code:string;wabaId:string;phoneId:string;pin?:string;coexistence?:boolean}){
 requireChannels();
 if(!/^[\w-]{43}$/.test(input.state)||!/^[\w-]{43}$/.test(browser)||!input.code||input.code.length>4096||!numericAsset(input.wabaId)||!numericAsset(input.phoneId)||(input.pin&&!/^\d{6}$/.test(input.pin)))throw new RequestError('Finish choosing and verifying a WhatsApp number in Meta, then reconnect.');
 const rows=await db()`DELETE FROM channel_signup_transactions WHERE state_hash=${hashToken(input.state)} AND browser_hash=${hashToken(browser)}
  AND owner_user_id=${owner.id} AND owner_token_version=${owner.token_version} AND business_id=${businessId} AND expires_at>now() RETURNING state_hash`;
 if(!rows.length)throw new RequestError('WhatsApp connection expired or was already used. Start again.',409);
 const config=facebookConfig();
 const exchanged=await graph('oauth/access_token',undefined,{},new URLSearchParams({client_id:config.appId,client_secret:config.appSecret,code:input.code}));
 const token=exchanged.access_token;
 if(typeof token!=='string'||token.length<8||token.length>8192||/[\r\n]/.test(token))throw new RequestError('Meta returned no usable authorization.',422);
 const debug=(await graph('debug_token',config.appId+'|'+config.appSecret,{input_token:token})).data;
 const now=Date.now()/1000;
 if(!debug?.is_valid||String(debug.app_id)!==config.appId||!numericAsset(String(debug.user_id||''))||!['USER','SYSTEM_USER'].includes(debug.type)||!['whatsapp_business_management','whatsapp_business_messaging'].every(scope=>debug.scopes?.includes(scope))||!Number.isFinite(debug.expires_at)||debug.expires_at!==0&&debug.expires_at<=now+30||debug.data_access_expires_at&&debug.data_access_expires_at<=now)throw new RequestError('Meta did not authorize WhatsApp messaging for this app.',403);
 const result=await graph(input.wabaId+'/phone_numbers',token,{fields:'id,display_phone_number,verified_name,code_verification_status,platform_type',limit:'100'});
 const phone=Array.isArray(result.data)?result.data.find((p:any)=>String(p.id)===input.phoneId):null;
 if(!phone||phone.code_verification_status!=='VERIFIED')throw new RequestError('Choose a verified phone number belonging to the authorized WhatsApp Business Account.',403);
 await assertAssetAvailable(businessId,'whatsapp',input.phoneId);
 // Registration is explicitly requested by the owner with their PIN. Existing app/coexistence numbers are not re-registered.
 if(input.pin&&!input.coexistence){const registered=await graph(input.phoneId+'/register',token,{},new URLSearchParams({messaging_product:'whatsapp',pin:input.pin}));if(registered.success!==true)throw new RequestError('Complete phone registration in WhatsApp Manager before reconnecting.',422);}
 const subscribed=await graph(input.wabaId+'/subscribed_apps',token,{},new URLSearchParams());
 if(subscribed.success!==true)throw new RequestError('Meta did not confirm the WhatsApp subscription.',422);
 const expiry=Math.min(debug.expires_at||now+60*86400,debug.data_access_expires_at||now+60*86400,now+60*86400);
 await saveChannel(owner,businessId,'whatsapp',input.phoneId,input.wabaId,String(phone.verified_name||phone.display_phone_number).slice(0,200),token,new Date(expiry*1000),String(debug.user_id));
 return {id:input.phoneId,name:String(phone.verified_name||phone.display_phone_number)};
}

export async function channelStatus(businessId:string){
 const sql=db();
 const [channels,events,failures,calendar]=await Promise.all([
  sql`SELECT id,provider,external_id,display_name,expires_at,subscribed,auto_reply,connected_at FROM business_channels WHERE business_id=${businessId} ORDER BY provider,display_name`,
  sql`SELECT c.provider,c.display_name,o.status,o.error,o.created_at,o.sent_at FROM channel_outgoing o JOIN channel_conversations v ON v.business_id=o.business_id AND v.session_id=o.session_id JOIN business_channels c ON c.id=v.channel_id WHERE o.business_id=${businessId} ORDER BY o.created_at DESC LIMIT 15`,
  sql`SELECT c.provider,i.status,i.error,i.received_at FROM channel_incoming i JOIN business_channels c ON c.id=i.channel_id WHERE i.business_id=${businessId} AND i.status='failed' ORDER BY i.received_at DESC LIMIT 10`,
  sql`SELECT b.hours_verified AS hours,
    EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.active) AS service,
    EXISTS(SELECT 1 FROM staff_members s JOIN staff_hours h ON h.staff_id=s.id AND h.business_id=s.business_id
      WHERE s.business_id=b.id AND s.active AND h.weekday=ANY(b.open_days)
      AND GREATEST(h.start_time,b.open_time)<LEAST(h.end_time,b.close_time)) AS staff
    FROM businesses b WHERE b.id=${businessId}`,
 ]);
 return {channels,events,failures,readiness:channelReadiness(),messengerCalendar:calendar[0]};
}
