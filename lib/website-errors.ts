export type WebsiteFailureCode = 'MARKETPLACE_CATALOG_REQUIRED'|'ROBOTS_REDIRECT'|'OUTSIDE_SOURCE'|'DNS_TIMEOUT'|'PRIVATE_ADDRESS'|'NO_PUBLIC_IPV4'|
 'FETCH_TIMEOUT'|'PAGE_TOO_LARGE'|'REDIRECT_LIMIT'|'INVALID_CONTENT'|'UNSUPPORTED_ENCODING'|'SITEMAP_INVALID'|
 'DNS_LOOKUP'|'TLS_ERROR'|'NETWORK_ERROR'|'HTTP_ERROR'|'ROBOTS_BLOCKED'|'UNEXPECTED';

export class WebsiteReadError extends Error {
 constructor(public code:WebsiteFailureCode,message:string,public retryable=false){super(message);}
}
export class RobotsRestrictedError extends Error {}
export class WebsiteHttpError extends Error {
 constructor(public status:number){super(`Website returned HTTP ${status}. Public pages only; login-protected sites are not supported.`);}
}

/** Only controlled messages/codes reach the owner or logs; raw errors may contain private URLs/data. */
export function websiteReadFailure(error:unknown) {
 if(error instanceof WebsiteReadError)return {code:error.code,message:error.message,retryable:error.retryable};
 if(error instanceof RobotsRestrictedError)return {code:'ROBOTS_BLOCKED' as const,message:'The website blocks automated access to this page.',retryable:false};
 if(error instanceof WebsiteHttpError)return {code:'HTTP_ERROR' as const,message:`The website returned HTTP ${error.status}.`,retryable:error.status>=500,httpStatus:error.status};
 const code=error&&typeof error==='object'&&'code' in error&&typeof error.code==='string'?error.code:'';
 if(['ENOTFOUND','EAI_AGAIN','ENODATA'].includes(code))return {code:'DNS_LOOKUP' as const,message:'Website DNS could not be resolved from the scan server. Try again later.',retryable:true};
 if(['ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT'].includes(code)) {
  return {code:'TLS_ERROR' as const,message:'The website HTTPS certificate could not be verified.',retryable:false};
 }
 if(['ETIMEDOUT','ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH'].includes(code)) {
  return {code:'NETWORK_ERROR' as const,message:'The scan server could not connect to the website. Try again later.',retryable:true};
 }
 return {code:'UNEXPECTED' as const,message:'The scanner could not process this page.',retryable:true};
}
