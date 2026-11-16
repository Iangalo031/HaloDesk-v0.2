import {NextResponse} from 'next/server';
import {apiError, noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {ownerBusiness} from '@/lib/owner-auth';
import {boundedJson, requireSameOrigin, RequestError} from '@/lib/request-security';
import {supportId} from '@/lib/live-chat-model';

export const runtime='nodejs';

export async function POST(req:Request) {
  try {
    requireSameOrigin(req);
    const body=await boundedJson(req, 6_000);
    const access=await ownerBusiness(String(body.slug??''));
    if (!access) throw new RequestError('Owner access required.',403);
    if (body.confirmed!==true) throw new RequestError('Confirm the change before saving.');
    const sql=db(), business=access.business.id;
    if (body.action==='remove-note'||body.action==='edit-note') {
      const id=String(body.id??'');
      if (!supportId.test(id)) throw new RequestError('Choose an informational service.');
      let rows;
      if (body.action==='remove-note') {
        rows=await sql`DELETE FROM service_import_notes WHERE id=${id} AND business_id=${business} RETURNING id`;
      } else {
        const name=typeof body.name==='string'?body.name.trim():'';
        const description=typeof body.description==='string'?body.description.trim():'';
        const price=typeof body.price_text==='string'?body.price_text.trim():'';
        const duration=typeof body.duration_text==='string'?body.duration_text.trim():'';
        if (name.length<2||name.length>90||description.length>350||price.length>120||duration.length>120)
          throw new RequestError('Enter a name and short informational details.');
        rows=await sql`UPDATE service_import_notes SET name=${name}, description=${description},
          price_text=${price}, price_mode=CASE WHEN price_text=${price} THEN price_mode WHEN ${price}='' THEN 'not_provided' ELSE 'variable' END,
          duration_text=${duration}, duration_mode=CASE WHEN duration_text=${duration} THEN duration_mode WHEN ${duration}='' THEN 'not_provided' ELSE 'varies' END,
          updated_at=now() WHERE id=${id} AND business_id=${business} RETURNING id`;
      }
      if (!rows.length) throw new RequestError('Informational service unavailable.',404);
    } else {
      if (body.action!=='remove-sources'&&body.action!=='replace-business') throw new RequestError('Choose a Business Brain action.');
      if (typeof body.revision!=='number'||!Number.isInteger(body.revision)||body.revision<0)
        throw new RequestError('Refresh this page before continuing.',409);
      let replacement:string|null=null;
      if (body.action==='replace-business') {
        const name=typeof body.name==='string'?body.name.trim():'';
        const category=typeof body.category==='string'?body.category.trim():'';
        const description=typeof body.description==='string'?body.description.trim():'';
        if (name.length<2||name.length>100||category.length<2||category.length>60||description.length>1000)
          throw new RequestError('Enter a valid business name, category, and description.');
        replacement=JSON.stringify({name,category,description});
      }
      const [result]=await sql`SELECT halodesk_remove_brain_sources(${business}::uuid,${access.owner.id}::uuid,
        ${body.revision}::integer,${replacement}::jsonb) AS changed`;
      if (!result?.changed) throw new RequestError('Business information changed. Refresh and try again.',409);
    }
    return NextResponse.json({ok:true},{headers:noStore});
  } catch(error) {
    if (error&&typeof error==='object'&&'code' in error&&error.code==='23505')
      return apiError(new RequestError('An informational service already uses that name.',409));
    return apiError(error);
  }
}
