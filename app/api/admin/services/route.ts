import {boundedJson} from '@/lib/request-security';
import {sameOrigin} from '@/lib/owner-auth';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db, findBusiness } from '@/lib/db';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!await isAdmin()) return NextResponse.json({error:'Unauthorized'},{status:401});
  try{
    const body=await boundedJson(req);const business=await findBusiness(String(body.slug||''));
    if(!business) return NextResponse.json({error:'Business not found.'},{status:404});
    const name=String(body.name||'').trim(),description=String(body.description||'').trim();
    const currency=String(body.currency||'').trim().toUpperCase();
    if(body.price===null||body.price===''||body.price===undefined||!Intl.supportedValuesOf('currency').includes(currency))return NextResponse.json({error:'Explicit price and currency are required.'},{status:400});
    const duration=Number(body.duration_minutes),price=Number(body.price);
    if(name.length<2||name.length>90||description.length>350||!Number.isInteger(duration)||duration<15||duration>240||duration%15!==0||!Number.isFinite(price)||price<0||price>9999999)
      return NextResponse.json({error:'Invalid service values.'},{status:400});
    const sql=db();
    await sql`INSERT INTO services(business_id,name,description,duration_minutes,price,currency) VALUES (${business.id},${name},${description},${duration},${price},${currency})`;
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
    const name=String(body.name||'').trim(),description=String(body.description||'').trim();
    const currency=String(body.currency||'').trim().toUpperCase();
    if(body.price===null||body.price===''||body.price===undefined||!Intl.supportedValuesOf('currency').includes(currency))return NextResponse.json({error:'Explicit price and currency are required.'},{status:400});
    const duration=Number(body.duration_minutes),price=Number(body.price),active=body.active===true;
    if(name.length<2||name.length>90||description.length>350||!Number.isInteger(duration)||duration<15||duration>240||duration%15!==0||!Number.isFinite(price)||price<0||price>9999999)
      return NextResponse.json({error:'Invalid service values.'},{status:400});
    const sql=db();
    const rows=await sql`UPDATE services SET name=${name},description=${description},duration_minutes=${duration},price=${price},currency=${currency},active=${active} WHERE business_id=${business.id} AND id=${id} RETURNING id`;
    if(!rows.length)return NextResponse.json({error:'Service not found.'},{status:404});
    return NextResponse.json({ok:true});
  }catch(e:unknown){
    if(typeof e==='object' && e!==null && 'code' in e && (e as {code:string}).code==='23505') return NextResponse.json({error:'Service name already exists.'},{status:409});
    console.error('Update service error',e);return NextResponse.json({error:'Unable to update service.'},{status:503});
  }
}
