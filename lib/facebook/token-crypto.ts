import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {RequestError} from '../request-security';
function key(){const value=process.env.META_TOKEN_ENCRYPTION_KEY||'';if(!/^[a-f0-9]{64}$/i.test(value))throw new RequestError('Facebook token storage is not configured.',503,'FACEBOOK_NOT_CONFIGURED');return Buffer.from(value,'hex');}
export function sealFacebookToken(token:string,context:string){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);cipher.setAAD(Buffer.from('halodesk-meta-v1:'+context));
 const encrypted=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
 return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
}
export function openFacebookToken(value:string,context:string){
 try{const [version,iv,tag,payload,...extra]=value.split('.');if(version!=='v1'||extra.length||!iv||!tag||!payload)throw Error();
  const decipher=createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'base64url'));decipher.setAAD(Buffer.from('halodesk-meta-v1:'+context));decipher.setAuthTag(Buffer.from(tag,'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(payload,'base64url')),decipher.final()]).toString('utf8');
 }catch{throw new RequestError('Reconnect Facebook to refresh Page access.',409,'FACEBOOK_RECONNECT_REQUIRED');}
}
