import {RequestError} from '../request-security';
export function facebookReadiness(env:Record<string,string|undefined>=process.env){
 const issues:string[]=[];
 if(env.HALODESK_FACEBOOK_ENABLED!=='true')issues.push('HALODESK_FACEBOOK_ENABLED');
 if(!/^\d{1,40}$/.test(env.META_FACEBOOK_APP_ID||''))issues.push('META_FACEBOOK_APP_ID');
 if((env.META_FACEBOOK_APP_SECRET||'').length<16)issues.push('META_FACEBOOK_APP_SECRET');
 if(!/^v\d{1,2}\.\d{1,2}$/.test(env.META_FACEBOOK_GRAPH_VERSION||''))issues.push('META_FACEBOOK_GRAPH_VERSION');
 if(!/^[a-f0-9]{64}$/i.test(env.META_TOKEN_ENCRYPTION_KEY||''))issues.push('META_TOKEN_ENCRYPTION_KEY');
 if(env.META_FACEBOOK_CONFIG_ID&&!/^\d{1,40}$/.test(env.META_FACEBOOK_CONFIG_ID))issues.push('META_FACEBOOK_CONFIG_ID');
 if(env.META_FACEBOOK_LOGIN_CONFIG_ID&&!/^\d{1,40}$/.test(env.META_FACEBOOK_LOGIN_CONFIG_ID))issues.push('META_FACEBOOK_LOGIN_CONFIG_ID');
 if(env.META_FACEBOOK_CHANNEL_CONFIG_ID&&!/^\d{1,40}$/.test(env.META_FACEBOOK_CHANNEL_CONFIG_ID))issues.push('META_FACEBOOK_CHANNEL_CONFIG_ID');
 if(!env.DATABASE_URL?.trim())issues.push('DATABASE_URL');
 if((env.ADMIN_SESSION_SECRET||'').length<32)issues.push('ADMIN_SESSION_SECRET');
 let origin='';
 try{const url=new URL(env.HALODESK_BASE_URL||'');
  if(url.username||url.password||url.search||url.hash||!['','/'].includes(url.pathname))throw Error();
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(url.protocol!=='https:'&&!(env.NODE_ENV!=='production'&&url.protocol==='http:'&&local))throw Error();
  origin=url.origin;
 }catch{issues.push('HALODESK_BASE_URL');}
 return {ready:issues.length===0,issues,origin};
}
export function facebookConfig(){
 const status=facebookReadiness();
 if(!status.ready)throw new RequestError('Facebook connection is not configured on this HaloDesk installation. Use a website or upload your own business files for now.',503,'FACEBOOK_NOT_CONFIGURED');
 return {origin:status.origin,appId:process.env.META_FACEBOOK_APP_ID!,appSecret:process.env.META_FACEBOOK_APP_SECRET!,version:process.env.META_FACEBOOK_GRAPH_VERSION!,configId:process.env.META_FACEBOOK_CONFIG_ID||'',loginConfigId:process.env.META_FACEBOOK_LOGIN_CONFIG_ID||'',redirectUri:status.origin+'/api/auth/facebook/callback'};
}
export function facebookSourceHint(raw:unknown){
 if(typeof raw!=='string'||raw.length>2048)return '';
 try{const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port)return '';
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(!['facebook.com','fb.com','fb.me','fb.watch'].some(domain=>host===domain||host.endsWith('.'+domain)))return '';
  return 'https://'+host+url.pathname;
 }catch{return '';}
}
export const facebookMessages:Record<string,string>={
 setup:'Facebook connection is not configured on this HaloDesk installation. You can use a regular website or upload your own business files.',
 denied:'Facebook authorization was canceled or declined. You can try again or upload your business files.',
 expired:'This Facebook sign-in request expired or changed. Start a new connection from this page.',
 link_required:'An owner account already uses this email. Sign in with your existing HaloDesk login, then open Facebook Pages and link your Facebook account.',
 conflict:'This Facebook account is linked to a different HaloDesk owner, or this owner already has another Facebook identity. Sign in with the matching account.',
 account:'This owner account is unavailable or needs its existing password setup completed.',
 permissions:'Page access was not granted. Reconnect and allow access to the Page you want to import, or upload your own business files.',
 unavailable:'Facebook sign-in could not finish. Try again or use your existing owner login. No business knowledge was published.'
};
