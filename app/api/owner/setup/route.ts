import {NextResponse} from 'next/server';
import {getOwner} from '@/lib/owner-auth';
import {createTrialWorkspace,publicSignupEnabled} from '@/lib/owner-onboarding';
import {ownerBetaEligible} from '@/lib/owner-beta';
import {boundedJson,rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 requireSameOrigin(req);const owner=await getOwner();
 if(!owner||owner.force_password_change)throw new RequestError('Sign in to set up your business.',401);
 if(!publicSignupEnabled()&&!ownerBetaEligible(owner.email))throw new RequestError('Trial signup is not open yet.',403);
 const body=await boundedJson(req,4000);
 await rateLimit('owner-trial:'+owner.id,5,86400);await rateLimit('owner-trial-global',50,86400);
 const clean=(value:unknown)=>typeof value==='string'?value.trim():'';
 const slug=await createTrialWorkspace(owner,clean(body.name),clean(body.category),clean(body.timezone));
 return NextResponse.json({slug},{headers:noStore});
}catch(error){return apiError(error);}}
