import {NextResponse} from 'next/server';
import {boundedRequest,hashToken} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
import {verifyFacebookSignedRequest} from '@/lib/facebook/oauth';
import {revokeFacebookSubject} from '@/lib/facebook/accounts';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 const bounded=await boundedRequest(req,20000),form=await bounded.formData();
 const raw=form.get('signed_request'),subject=verifyFacebookSignedRequest(raw);await revokeFacebookSubject(subject,hashToken(String(raw)));
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
