import {NextResponse} from 'next/server';
import {RateLimitError,RequestError} from './request-security';
export const noStore={'Cache-Control':'no-store'};
export function apiError(error:unknown){
 if(error instanceof RateLimitError)return NextResponse.json({
  error:error.message,code:error.code,retry_after_seconds:error.retryAfterSeconds,
 },{status:429,headers:{...noStore,'Retry-After':String(error.retryAfterSeconds)}});
 if(error instanceof RequestError)return NextResponse.json({error:error.message,code:error.code},{status:error.status,headers:noStore});
 console.error('HaloDesk operation failed:',error instanceof Error?error.name:'unknown');
 return NextResponse.json({error:'We couldn’t complete this action. Please try again. If the problem continues, contact HaloDesk support.'},{status:503,headers:noStore});
}
