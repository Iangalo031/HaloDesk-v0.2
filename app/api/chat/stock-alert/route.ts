import {NextResponse} from 'next/server';
import {findBusiness} from '@/lib/db';
import {requireSameOrigin,boundedJson,rateLimit,sourceKey,RequestError} from '@/lib/request-security';
import {registerStockAlert,cancelStockAlert} from '@/lib/stock-alerts';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 requireSameOrigin(req);const b=await boundedJson(req,6000);
 await rateLimit('stock-alert:'+sourceKey(req),10);
 if(b.action==='cancel')return NextResponse.json(await cancelStockAlert(String(b.token||'')),{headers:noStore});
 if(b.action!=='subscribe')throw new RequestError('Open a new in-chat alert to confirm your request.');
 const business=await findBusiness(String(b.slug||''));if(!business)throw new RequestError('Business unavailable.',404);
 const result=await registerStockAlert(business,String(b.session_id||''),String(b.token||''),b.consent);
 return NextResponse.json(result,{headers:noStore});
}catch(e){return apiError(e);}}
