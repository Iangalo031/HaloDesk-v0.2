import {NextResponse} from 'next/server';
import {ownerBusiness} from '@/lib/owner-auth';
import {businessUsage} from '@/lib/usage';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{const access=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});return NextResponse.json(await businessUsage(access.business),{headers:noStore});}catch(e){return apiError(e);}}
