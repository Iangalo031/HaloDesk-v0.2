import {boundedJson} from '@/lib/request-security';
import {sameOrigin} from '@/lib/owner-auth';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db, findBusiness } from '@/lib/db';
import {serviceSettingsInput} from '@/lib/booking-setup';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!await isAdmin()) return NextResponse.json({error:'Unauthorized'},{status:401});
  try{
    const body=await boundedJson(req);const business=await findBusiness(String(body.slug||''));
    if(!business) return NextResponse.json({error:'Business not found.'},{status:404});
    const data=serviceSettingsInput(body);
    if(!data)return NextResponse.json({error:'Invalid service values.'},{status:400});
    const sql=db();
    await sql`INSERT INTO services(business_id,name,description,duration_minutes,price,currency,price_note)
      VALUES (${business.id},${data.name},${data.description},${data.duration},${data.price},${data.currency},${data.priceNote})`;
    return NextResponse.json({ok:true});
  }catch(e:unknown){
    if(typeof e==='object' && e!==null && 'code' in e && (e as {code:string}).code==='23505') return NextResponse.json({error:'Service name already exists.'},{status:409});
    console.error('Add service error',e);return NextResponse.json({error:'Unable to add service.'},{status:503});
  }
}
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!await isAdmin()) return NextResponse.json({error:'Unauthorized'},{status:401});
  try{
    const body=await boundedJson(req); const id=String(body.id||'');const slug=String(body.slug||'');
    if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:'Invalid service ID.'},{status:400});
    const business=await findBusiness(slug);if(!business)return NextResponse.json({error:'Business not found.'},{status:404});
    const data=serviceSettingsInput(body),active=body.active===true;
    if(!data)return NextResponse.json({error:'Invalid service values.'},{status:400});
    const sql=db();
    const rows=await sql`UPDATE services SET name=${data.name},description=${data.description},duration_minutes=${data.duration},
      price=${data.price},currency=${data.currency},price_note=${data.priceNote},active=${active} WHERE business_id=${business.id} AND id=${id} RETURNING id`;
    if(!rows.length)return NextResponse.json({error:'Service not found.'},{status:404});
    return NextResponse.json({ok:true});
  }catch(e:unknown){
    if(typeof e==='object' && e!==null && 'code' in e && (e as {code:string}).code==='23505') return NextResponse.json({error:'Service name already exists.'},{status:409});
    console.error('Update service error',e);return NextResponse.json({error:'Unable to update service.'},{status:503});
  }
}
