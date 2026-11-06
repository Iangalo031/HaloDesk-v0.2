import {NextResponse} from 'next/server';
import {RateLimitError,RequestError} from './request-security';
export const noStore={'Cache-Control':'no-store'};
export function apiError(error:unknown){
 if(error instanceof RateLimitError)return NextResponse.json({
  error:error.message,code:error.code,retry_after_seconds:error.retryAfterSeconds,
 },{status:429,headers:{...noStore,'Retry-After':String(error.retryAfterSeconds)}});
 if(error instanceof RequestError)return NextResponse.json({error:error.message,code:error.code},{status:error.status,headers:noStore});
 console.error('HaloDesk operation failed:',error instanceof Error?error.name:'unknown');
 return NextResponse.json({error:'Service unavailable. Check server configuration and try again. No data was published.'},{status:503,headers:noStore});
}
