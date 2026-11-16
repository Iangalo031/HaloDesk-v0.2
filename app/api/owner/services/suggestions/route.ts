import {NextResponse} from 'next/server';
import {apiError,noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {readPublishedBookingDrafts} from '@/lib/business-sync';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {catalogKey} from '@/lib/preview-catalog';
import {boundedJson,RequestError} from '@/lib/request-security';

export const runtime='nodejs';

export async function POST(req:Request){
 try{
  if(!sameOrigin(req))throw new RequestError('Invalid request origin.',403);
  const body=await boundedJson(req,8_000),access=await ownerBusiness(String(body.slug||''));
  if(!access)throw new RequestError('Not authorized for this business.',403);
  const id=access.business.id;
  const ready=await readPublishedBookingDrafts(id);
  if(!ready||ready.status==='unavailable')throw new RequestError('Run Website sync in Business Brain to prepare booking drafts.',409);
  const existing=await db()`SELECT name FROM services WHERE business_id=${id}`;
  const known=new Set(existing.map(row=>catalogKey(String(row.name))));
  const suggestions=ready.suggestions.filter(service=>!known.has(catalogKey(service.name)));
  return NextResponse.json({suggestions},{headers:noStore});
 }catch(error){
  return apiError(error);
 }
}
