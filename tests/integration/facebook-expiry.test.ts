import {describe,it,expect} from 'vitest';
import {facebookAuthorizationDeadline,FACEBOOK_AUTHORIZATION_MAX_SECONDS} from '@/lib/facebook/token-expiry';
import {OAuthDiagnosticError} from '@/lib/oauth-diagnostics';
const now=Date.UTC(2026,10,8,9,0,0),seconds=now/1000;
describe('Meta token expiry representations',()=>{
 it.each([0,'0'])('bounds explicitly non-expiring metadata instead of treating %s as epoch 1970',value=>{
  expect(facebookAuthorizationDeadline({expires_at:value,data_access_expires_at:value},now).getTime()).toBe(now+FACEBOOK_AUTHORIZATION_MAX_SECONDS*1000);
 });
 it('bounds unreported expiry after live identity verification',()=>{
  expect(facebookAuthorizationDeadline({},now).getTime()).toBe(now+FACEBOOK_AUTHORIZATION_MAX_SECONDS*1000);
 });
 it('uses a reported data-access deadline when the token has no reported expiry',()=>{
  expect(facebookAuthorizationDeadline({data_access_expires_at:seconds+3600},now).getTime()).toBe(now+3_600_000);
 });
 it('normalizes numeric-string Unix seconds and chooses the earliest real deadline',()=>{
  expect(facebookAuthorizationDeadline({expires_at:String(seconds+7200),data_access_expires_at:String(seconds+3600)},now).getTime()).toBe(now+3_600_000);
 });
 it('honors finite token expiry when data-access expiry is zero or omitted',()=>{
  for(const access of [undefined,0,'0'])expect(facebookAuthorizationDeadline({expires_at:seconds+3600,data_access_expires_at:access},now).getTime()).toBe(now+3_600_000);
 });
 it('retains the local reauthorization cap for very distant provider dates',()=>{
  expect(facebookAuthorizationDeadline({expires_at:253402300799},now).getTime()).toBe(now+FACEBOOK_AUTHORIZATION_MAX_SECONDS*1000);
 });
 it.each([seconds-10,String(seconds-10),seconds+30])('rejects a finite expired or imminently expiring token (%s)',value=>{
  try{facebookAuthorizationDeadline({expires_at:value},now);throw Error('unexpected acceptance');}
  catch(error){expect(error).toBeInstanceOf(OAuthDiagnosticError);expect((error as OAuthDiagnosticError).diagnostics.expiryReason).toBe('token_expired');}
 });
 it('rejects expired data access even when the token has no expiry',()=>{
  expect(()=>facebookAuthorizationDeadline({expires_at:0,data_access_expires_at:String(seconds-10)},now)).toThrow('verification failed');
 });
 it.each([-1,NaN,Infinity,true,false,'','garbage','123junk',' 123','1e10','000','-1',1.5,now,Number.MAX_SAFE_INTEGER])('rejects malformed token timestamp %s',value=>{
  expect(()=>facebookAuthorizationDeadline({expires_at:value},now)).toThrow('verification failed');
 });
 it.each(['garbage',true,-1,now])('rejects malformed data-access timestamp %s',value=>{
  expect(()=>facebookAuthorizationDeadline({expires_at:0,data_access_expires_at:value},now)).toThrow('verification failed');
 });
});
