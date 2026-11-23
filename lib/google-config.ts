type Environment=Record<string,string|undefined>;
const placeholder=/^(?:your[-_ ]|replace[-_ ]?me|change[-_ ]?me|placeholder|example|paste[-_ ]|<)|(?:_HERE|_GOES_HERE)$/i;
export function googleOwnerReadiness(env:Environment=process.env){
 const issues:string[]=[];
 const placeholders=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET'].filter(name=>placeholder.test(env[name]?.trim()||''));
 const enabled=env.HALODESK_GOOGLE_ENABLED==='true';
 const clientId=env.GOOGLE_CLIENT_ID?.trim();
 if(!enabled)issues.push('HALODESK_GOOGLE_ENABLED');
 if(!clientId||placeholders.includes('GOOGLE_CLIENT_ID')||!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId))issues.push('GOOGLE_CLIENT_ID');
 if(!env.GOOGLE_CLIENT_SECRET?.trim()||placeholders.includes('GOOGLE_CLIENT_SECRET'))issues.push('GOOGLE_CLIENT_SECRET');
 if(!env.DATABASE_URL?.trim())issues.push('DATABASE_URL');
 if((env.ADMIN_SESSION_SECRET||'').length<32)issues.push('ADMIN_SESSION_SECRET');
 let origin:string|null=null;
 try{
  const base=new URL(env.HALODESK_BASE_URL||'');
  const local=['localhost','127.0.0.1','[::1]'].includes(base.hostname);
  if(base.username||base.password||base.pathname!=='/'||base.search||base.hash||
    (base.protocol!=='https:'&&!(local&&env.NODE_ENV!=='production'&&base.protocol==='http:')))throw Error();
  origin=base.origin;
 }catch{issues.push('HALODESK_BASE_URL');}
 return {enabled,ready:issues.length===0,issues,placeholders,origin,redirectUri:origin?origin+'/api/auth/google/callback':null};
}
export function googleOwnerCredentials(env:Environment=process.env){
 const readiness=googleOwnerReadiness(env);
 return readiness.ready?{clientId:env.GOOGLE_CLIENT_ID!.trim(),clientSecret:env.GOOGLE_CLIENT_SECRET!.trim(),
  origin:readiness.origin!,redirectUri:readiness.redirectUri!}:null;
}
