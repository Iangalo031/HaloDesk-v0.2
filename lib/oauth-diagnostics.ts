import {randomBytes} from 'node:crypto';
import {RequestError} from './request-security';

export type OAuthStage='configuration'|'state'|'channel_access'|'token_exchange'|'identity'|'account'|'page_access'|'session'|'google_verification';
type IdentityCheck='validity'|'application'|'token_type'|'subject'|'expiry'|'profile_subject'|'nonce'|'issuer'|'audience'|'signature'|'claims';
type SafeDetails={providerCode?:number;providerSubcode?:number;httpStatus?:number;identityCheck?:IdentityCheck;providerError?:string;tokenType?:string;expiryReason?:'token_malformed'|'data_access_malformed'|'token_expired'|'data_access_expired'};
export class OAuthDiagnosticError extends RequestError{
 constructor(message:string,status:number,code:string,public readonly diagnostics:SafeDetails){super(message,status,code);}
}
const sqlStates=new Set(['23502','23503','23505','42703','42P01','42501','28P01','28000','3D000','53300','08000','08001','08003','08006','57014','57P01','XX000']);
export function safeSqlState(error:unknown):string|undefined{
 const code=typeof error==='object'&&error!==null&&'code' in error?error.code:undefined;
 return typeof code==='string'&&sqlStates.has(code)?code:undefined;
}
const failureCodes=new Set(['FACEBOOK_NOT_CONFIGURED','FACEBOOK_FLOW_INVALID','FACEBOOK_LINK_REQUIRED','FACEBOOK_ACCOUNT_CONFLICT','FACEBOOK_OWNER_UNAVAILABLE','FACEBOOK_UNAVAILABLE','FACEBOOK_RECONNECT_REQUIRED','FACEBOOK_PERMISSION_REQUIRED','FACEBOOK_IDENTITY_INVALID','GOOGLE_EXCHANGE_REJECTED','GOOGLE_IDENTITY_INVALID','GOOGLE_INVITE','GOOGLE_LINK_REQUIRED','GOOGLE_CONFLICT','GOOGLE_EMAIL_REQUIRED']);
const checks=new Set(['validity','application','token_type','subject','expiry','profile_subject','nonce','issuer','audience','signature','claims']);
const providerErrors=new Set(['invalid_client','invalid_grant','redirect_uri_mismatch','access_denied','temporarily_unavailable','invalid_request','unsupported_grant_type']);
const tokenTypes=new Set(['USER','SYSTEM_USER','PAGE','APP']);
const expiryReasons=new Set(['token_malformed','data_access_malformed','token_expired','data_access_expired']);
function integer(value:unknown,max=2_147_483_647):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=max;}

// Deliberately select each field. Never log an error object, message, stack,
// request URL, profile, authorization code, token, cookie or database URL.
export function reportOAuthFailure(provider:'facebook'|'google',stage:OAuthStage,error:unknown):string{
 const reference=randomBytes(8).toString('hex');
 const code=error instanceof RequestError&&failureCodes.has(error.code)?error.code:'UNEXPECTED';
 const event:Record<string,string|number>={event:'halodesk.oauth.failure',provider,reference,stage,code};
 const sqlState=safeSqlState(error);if(sqlState)event.sqlState=sqlState;
 if(error instanceof OAuthDiagnosticError){
  const details=error.diagnostics;
  if(integer(details.providerCode))event.providerCode=details.providerCode;
  if(integer(details.providerSubcode))event.providerSubcode=details.providerSubcode;
  if(integer(details.httpStatus,599)&&details.httpStatus>=100)event.httpStatus=details.httpStatus;
  if(details.providerError&&providerErrors.has(details.providerError))event.providerError=details.providerError;
  if(details.identityCheck&&checks.has(details.identityCheck))event.identityCheck=details.identityCheck;
  if(details.tokenType)event.tokenType=tokenTypes.has(details.tokenType)?details.tokenType:'OTHER';
  if(details.expiryReason&&expiryReasons.has(details.expiryReason))event.expiryReason=details.expiryReason;
 }
 console.error('[HaloDesk OAuth]',JSON.stringify(event));
 return reference;
}
