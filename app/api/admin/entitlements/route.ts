import {NextResponse} from 'next/server';
import {isAdmin} from '@/lib/auth';
import {sameOrigin} from '@/lib/owner-auth';
import {db,findBusiness} from '@/lib/db';
import {boundedJson,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function PUT(req:Request){try{
 if(!sameOrigin(req)||!await isAdmin())throw new RequestError('Admin authorization required.',403);
 const body=await boundedJson(req,8_000),b=await findBusiness(String(body.slug||''));if(!b)throw new RequestError('Business not found.',404);
 if(!['free','growth','scale'].includes(body.plan)||!['active','trial','suspended'].includes(body.status))throw new RequestError('Invalid plan or status.');
 const end=body.status==='trial'?new Date(Date.now()+7*86400000).toISOString():null;
 const sql=db();await sql`INSERT INTO business_entitlements(business_id,plan,status,trial_ends_at) VALUES(${b.id},${body.plan},${body.status},${end})
  ON CONFLICT(business_id) DO UPDATE SET plan=EXCLUDED.plan,status=EXCLUDED.status,trial_ends_at=EXCLUDED.trial_ends_at,updated_at=now()`;
 return NextResponse.json({ok:true,billing_enabled:false},{headers:noStore});
}catch(e){return apiError(e);}}
export async function GET(req:Request){try{
 if(!await isAdmin())throw new RequestError('Admin authorization required.',403);
 const b=await findBusiness(new URL(req.url).searchParams.get('slug')||'');if(!b)throw new RequestError('Business not found.',404);
 const {businessUsage}=await import('@/lib/usage');return NextResponse.json(await businessUsage(b),{headers:noStore});
}catch(e){return apiError(e);}}
