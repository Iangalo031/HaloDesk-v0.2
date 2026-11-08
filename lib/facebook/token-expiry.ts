import {OAuthDiagnosticError} from '../oauth-diagnostics';

// This is our local reauthorization deadline, never a claim that Meta issued
// a permanent session. Every login still verifies the token with Meta.
export const FACEBOOK_AUTHORIZATION_MAX_SECONDS=60*24*60*60;
const MAX_UNIX_SECONDS=253402300799;
type Timestamp={kind:'not_reported'|'invalid'|'no_expiry'|'finite';value?:number};
function timestamp(value:unknown):Timestamp{
 if(value===undefined||value===null)return {kind:'not_reported'};
 const number=typeof value==='string'&&/^(0|[1-9][0-9]{0,11})$/.test(value)?Number(value):value;
 if(typeof number!=='number'||!Number.isSafeInteger(number)||number<0||number>MAX_UNIX_SECONDS)return {kind:'invalid'};
 return {kind:number===0?'no_expiry':'finite',value:number};
}

// Call only after live Meta verification of is_valid, app, USER type and subject.
// Missing/zero expiry is not epoch 1970. A finite data-access limit still wins.
export function facebookAuthorizationDeadline(data:{expires_at?:unknown;data_access_expires_at?:unknown},nowMs=Date.now()):Date{
 const now=Math.floor(nowMs/1000),token=timestamp(data.expires_at),access=timestamp(data.data_access_expires_at);
 const reason=token.kind==='invalid'?'token_malformed':
  access.kind==='invalid'?'data_access_malformed':
  token.kind==='finite'&&token.value! <= now+30?'token_expired':
  access.kind==='finite'&&access.value! <= now+30?'data_access_expired':null;
 if(reason)throw new OAuthDiagnosticError('Facebook identity verification failed. Start a new sign-in.',401,'FACEBOOK_IDENTITY_INVALID',{identityCheck:'expiry',tokenType:'USER',expiryReason:reason});
 const deadlines=[now+FACEBOOK_AUTHORIZATION_MAX_SECONDS];
 if(token.kind==='finite')deadlines.push(token.value!);
 if(access.kind==='finite')deadlines.push(access.value!);
 return new Date(Math.min(...deadlines)*1000);
}
