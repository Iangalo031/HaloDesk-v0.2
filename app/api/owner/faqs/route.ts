import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {boundedJson,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const a=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');if(!a)throw new RequestError('Not authorized.',403);
 const sql=db();return NextResponse.json({faqs:await sql`SELECT id,question,answer FROM business_faqs WHERE business_id=${a.business.id} ORDER BY question LIMIT 200`},{headers:noStore});
}catch(e){return apiError(e);}}
async function mutate(req:Request,method:'POST'|'PATCH'|'DELETE'){try{
 if(!sameOrigin(req))throw new RequestError('Invalid origin.',403);
 const body=await boundedJson(req),a=await ownerBusiness(String(body.slug||''));if(!a)throw new RequestError('Not authorized.',403);
 const id=String(body.id||''),sql=db();if(method!=='POST'&&!/^[0-9a-f-]{36}$/i.test(id))throw new RequestError('Invalid FAQ.');
 if(method==='DELETE'){await sql`DELETE FROM business_faqs WHERE id=${id} AND business_id=${a.business.id}`;return NextResponse.json({ok:true},{headers:noStore});}
 const question=typeof body.question==='string'?body.question.trim():'',answer=typeof body.answer==='string'?body.answer.trim():'';
 if(body.confirmed!==true||question.length<4||question.length>250||answer.length<2||answer.length>1500)throw new RequestError('Provide a question and answer and confirm the facts before publishing.');
 const rows=method==='POST'?await sql`INSERT INTO business_faqs(business_id,question,answer) VALUES(${a.business.id},${question},${answer}) RETURNING id`:
  await sql`UPDATE business_faqs SET question=${question},answer=${answer} WHERE id=${id} AND business_id=${a.business.id} RETURNING id`;
 if(!rows.length)throw new RequestError('FAQ not found.',404);
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){if(e&&typeof e==='object'&&'code' in e&&e.code==='23505')return NextResponse.json({error:'This FAQ already exists.'},{status:409});return apiError(e);}}
export const POST=(req:Request)=>mutate(req,'POST');export const PATCH=(req:Request)=>mutate(req,'PATCH');export const DELETE=(req:Request)=>mutate(req,'DELETE');
