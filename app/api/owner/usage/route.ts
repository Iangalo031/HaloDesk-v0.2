import {NextResponse} from 'next/server';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {businessUsage} from '@/lib/usage';
import {apiError,noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {aiUsageCaps} from '@/lib/ai-usage-model';
import {boundedJson,RequestError} from '@/lib/request-security';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{const access=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});return NextResponse.json(await businessUsage(access.business),{headers:noStore});}catch(e){return apiError(e);}}
export async function PATCH(req:Request){try{
 if(!sameOrigin(req))throw new RequestError('Invalid request origin.',403);
 const body=await boundedJson(req,3000),access=await ownerBusiness(String(body.slug||''));
 if(!access)throw new RequestError('Not authorized for this business.',403);
 const {daily,monthly,revision}=body;
 if(!Number.isInteger(daily)||daily<0||daily>aiUsageCaps.daily||!Number.isInteger(monthly)||monthly<0||monthly>aiUsageCaps.monthly||!Number.isInteger(revision)||revision<0)
   throw new RequestError(`Choose whole numbers from 0–${aiUsageCaps.daily} daily and 0–${aiUsageCaps.monthly} monthly.`);
 const sql=db();
 await sql`INSERT INTO business_ai_limits(business_id) VALUES(${access.business.id}) ON CONFLICT DO NOTHING`;
 const saved=await sql`UPDATE business_ai_limits SET daily_limit=${daily},monthly_limit=${monthly},revision=revision+1,updated_at=now()
   WHERE business_id=${access.business.id} AND revision=${revision}
   AND EXISTS(SELECT 1 FROM business_memberships WHERE business_id=${access.business.id} AND owner_user_id=${access.owner.id} AND role='owner' AND active)
   RETURNING business_id`;
 if(!saved.length)throw new RequestError('These limits changed in another window. Reload the usage information and try again.',409);
 return NextResponse.json(await businessUsage(access.business),{headers:noStore});
}catch(error){return apiError(error);}}
