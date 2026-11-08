import {createHmac} from 'node:crypto';
import {facebookConfig} from './config';
import {RequestError} from '../request-security';
import {normalizeEmail} from '../credentials';
import {OAuthDiagnosticError} from '../oauth-diagnostics';
export type FacebookProfile={id:string;name:string;email:string|null;expiresAt:Date;scopes:string[]};
export type FacebookPage={id:string;name:string;category:string;access_token:string};
const numeric=/^\d{1,40}$/;
function tokenValue(value:unknown):value is string{return typeof value==='string'&&value.length>=8&&value.length<=8192&&!/[\r\n]/.test(value);}
export async function graph(path:string,token:string|undefined,params:Record<string,string>={},body?:URLSearchParams){
 const config=facebookConfig(),url=new URL(`https://graph.facebook.com/${config.version}/${path}`);
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 if(token&&!path.endsWith('debug_token'))url.searchParams.set('appsecret_proof',createHmac('sha256',config.appSecret).update(token).digest('hex'));
 let response:Response;
 try{response=await fetch(url,{method:body?'POST':'GET',headers:token?{Authorization:'Bearer '+token}:undefined,body,signal:AbortSignal.timeout(12000),redirect:'error',cache:'no-store'});}catch{throw new RequestError('Facebook is unavailable. Try reconnecting later or upload your own business files.',502,'FACEBOOK_UNAVAILABLE');}
 const reader=response.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{if(!reader)throw Error();while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1_500_000){await reader.cancel();throw Error();}chunks.push(value);}}
 catch{throw new RequestError('Facebook returned an unreadable response.',502,'FACEBOOK_UNAVAILABLE');}finally{reader?.releaseLock();}
 let data:any;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RequestError('Facebook returned an unreadable response.',502,'FACEBOOK_UNAVAILABLE');}
 if(!response.ok||data.error){const code=Number(data.error?.code);throw new OAuthDiagnosticError(code===190?'Reconnect Facebook to renew Page access.':'Facebook did not permit this request. Reconnect with the required Page access, or upload your own files.',code===190?409:422,code===190?'FACEBOOK_RECONNECT_REQUIRED':'FACEBOOK_PERMISSION_REQUIRED',{providerCode:code,providerSubcode:Number(data.error?.error_subcode),httpStatus:response.status});}
 return data;
}
export async function exchangeFacebookCode(code:string,pages:boolean){
 const config=facebookConfig();
 const first=await graph('oauth/access_token',undefined,{},new URLSearchParams({client_id:config.appId,client_secret:config.appSecret,redirect_uri:config.redirectUri,code}));
 if(!tokenValue(first.access_token))throw new RequestError('Facebook sign-in returned no usable token.',502,'FACEBOOK_UNAVAILABLE');
 if(!pages)return String(first.access_token);
 const longer=await graph('oauth/access_token',undefined,{},new URLSearchParams({grant_type:'fb_exchange_token',client_id:config.appId,client_secret:config.appSecret,fb_exchange_token:first.access_token}));
 if(!tokenValue(longer.access_token))throw new RequestError('Facebook Page authorization could not finish.',502,'FACEBOOK_UNAVAILABLE');
 return String(longer.access_token);
}
export async function verifiedFacebookProfile(token:string):Promise<FacebookProfile>{
 const config=facebookConfig();
 // Meta requires input_token on this server-to-server endpoint. Never log URLs or raw errors.
 const result=await graph('debug_token',config.appId+'|'+config.appSecret,{input_token:token}),data=result.data;
 const now=Date.now()/1000;
 const identityCheck=!data?.is_valid?'validity':String(data.app_id)!==config.appId?'application':data.type!=='USER'?'token_type':!numeric.test(String(data.user_id))?'subject':!Number.isFinite(data.expires_at)||data.expires_at<=now+30||data.data_access_expires_at&&data.data_access_expires_at<=now?'expiry':null;
 if(identityCheck)throw new OAuthDiagnosticError('Facebook identity verification failed. Start a new sign-in.',401,'FACEBOOK_IDENTITY_INVALID',{identityCheck,tokenType:data?.type});
 const profile=await graph('me',token,{fields:'id,name,email'});
 if(String(profile.id)!==String(data.user_id))throw new OAuthDiagnosticError('Facebook identity verification failed.',401,'FACEBOOK_IDENTITY_INVALID',{identityCheck:'profile_subject'});
 const name=typeof profile.name==='string'?profile.name.trim().slice(0,100):'';
 return {id:String(profile.id),name:name.length>=2?name:'Facebook owner',email:normalizeEmail(profile.email),expiresAt:new Date(Math.min(data.expires_at,data.data_access_expires_at||data.expires_at)*1000),scopes:Array.isArray(data.scopes)?data.scopes.filter((s:unknown)=>typeof s==='string'):[]};
}
export async function managedFacebookPages(token:string):Promise<{pages:FacebookPage[];partial:boolean}>{
 const pages:FacebookPage[]=[];let after='';
 for(let n=0;n<5;n++){
  const result=await graph('me/accounts',token,{fields:'id,name,category,access_token',limit:'50',...(after?{after}:{})});
  if(!Array.isArray(result.data))throw new RequestError('Facebook Page list is unavailable.',502,'FACEBOOK_UNAVAILABLE');
  for(const p of result.data)if(numeric.test(String(p.id))&&typeof p.name==='string'&&tokenValue(p.access_token)&&!pages.some(x=>x.id===String(p.id)))pages.push({id:String(p.id),name:p.name.slice(0,200),category:typeof p.category==='string'?p.category.slice(0,120):'',access_token:p.access_token});
  const cursor=result.paging?.cursors?.after;
  if(!result.paging?.next||typeof cursor!=='string'||!cursor||cursor.length>2000)return {pages,partial:false};
  // Follow only a cursor on the fixed Graph endpoint; never follow a provider-supplied URL.
  after=cursor;
 }
 return {pages,partial:true};
}
export async function facebookBusinessSource(pageId:string,token:string){
 if(!numeric.test(pageId))throw new RequestError('Choose an authorized Facebook Page.');
 const base=await graph(pageId,token,{fields:'id,name,link'});
 if(String(base.id)!==pageId||typeof base.name!=='string')throw new RequestError('Facebook Page verification failed.',422,'FACEBOOK_PERMISSION_REQUIRED');
 const warnings:string[]=[],details:Record<string,unknown>={id:pageId,name:base.name};
 const fields=['about','description','category','website','phone','emails','hours','location'];
 await Promise.all(fields.map(async field=>{try{const result=await graph(pageId,token,{fields:field});if(result[field]!==undefined)details[field]=result[field];}catch(e){if(e instanceof RequestError&&e.code==='FACEBOOK_RECONNECT_REQUIRED')throw e;warnings.push(`Facebook did not return ${field}; leave it unknown unless you verify it.`);}}));
 let posts:unknown[]=[];
 try{const result=await graph(pageId+'/posts',token,{fields:'id,message,created_time,permalink_url',limit:'20'});posts=Array.isArray(result.data)?result.data.filter((p:any)=>typeof p.message==='string').map((p:any)=>({message:p.message.slice(0,6000),created_time:p.created_time})):[];}
 catch(e){if(e instanceof RequestError&&e.code==='FACEBOOK_RECONNECT_REQUIRED')throw e;warnings.push('Recent Page-authored posts were unavailable. Upload your own menu or document for missing details.');}
 const raw=`AUTHORIZED FACEBOOK PAGE PROFILE\n${JSON.stringify(details)}\n\nRECENT PAGE-AUTHORED POSTS (may be dated or superseded; never treat old promotions as current availability)\n${JSON.stringify(posts)}`;
 if(raw.length>42000)warnings.push('Only part of the Page text was analyzed. Review the original for omissions.');
 warnings.push('Facebook may omit services, prices, policies, or hours. Missing fields stay unknown. Verify dated posts and promotions before use.');
 return {name:base.name.slice(0,200),text:raw.slice(0,42000),warnings,source:`https://www.facebook.com/${pageId}`};
}
