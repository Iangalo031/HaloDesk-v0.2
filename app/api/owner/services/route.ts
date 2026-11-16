import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ownerBusiness, sameOrigin } from '@/lib/owner-auth';
export const runtime='nodejs';
function validService(body:Record<string,unknown>){
  if(body.price===null||body.price===''||body.price===undefined||body.duration_minutes===null||body.duration_minutes===''||body.duration_minutes===undefined)return null;
  const currency=String(body.currency||'').trim().toUpperCase();if(!Intl.supportedValuesOf('currency').includes(currency))return null;
  const name=String(body.name||'').trim(),description=String(body.description||'').trim(),duration=Number(body.duration_minutes),price=Number(body.price);
  if(name.length<2||name.length>90||description.length>350||!Number.isInteger(duration)||duration<15||duration>240||duration%15!==0||!Number.isFinite(price)||price<0||price>9999999) return null;
  return {name,description,duration,price,currency};
}
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized for this business.'},{status:403});
    const data=validService(body);
    if(!data)return NextResponse.json({error:'Invalid service values.'},{status:400});
    const revision=access.business.brain_revision??0;
    if(body.revision!==undefined&&body.revision!==revision)
      return NextResponse.json({error:'Business information changed. Reopen the booking form.'},{status:409});
    const sql=db();
    const inserted=await sql`WITH current_business AS (
      SELECT id FROM businesses WHERE id=${access.business.id} AND brain_revision=${revision} AND active FOR SHARE
    ) INSERT INTO services(business_id,name,description,duration_minutes,price,currency)
      SELECT b.id,${data.name},${data.description},${data.duration},${data.price},${data.currency}
      FROM current_business b JOIN business_memberships m ON m.business_id=b.id
      WHERE m.owner_user_id=${access.owner.id} AND m.role='owner' AND m.active RETURNING id`;
    return inserted.length?NextResponse.json({ok:true}):
      NextResponse.json({error:'Business information or access changed. Reopen the booking form.'},{status:409});
  }catch(e:unknown){
    if(typeof e==='object'&&e!==null&&'code'in e&&(e as {code:string}).code==='23505')return NextResponse.json({error:'Service name already exists.'},{status:409});
    console.error('Owner create service error',e);return NextResponse.json({error:'Unable to create service.'},{status:503});
  }
}
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized for this business.'},{status:403});
    const id=String(body.id||''),data=validService(body);
    if(!/^[0-9a-f-]{36}$/i.test(id)||!data)return NextResponse.json({error:'Invalid service values.'},{status:400});
    const sql=db();
    const rows=await sql`UPDATE services SET name=${data.name},description=${data.description},duration_minutes=${data.duration},price=${data.price},currency=${data.currency},active=${body.active===true}
      WHERE id=${id} AND business_id=${access.business.id} AND EXISTS(
        SELECT 1 FROM business_memberships m WHERE m.business_id=services.business_id AND m.owner_user_id=${access.owner.id} AND m.role='owner') RETURNING id`;
    return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Service not found.'},{status:404});
  }catch(e:unknown){
    if(typeof e==='object'&&e!==null&&'code'in e&&(e as {code:string}).code==='23505')return NextResponse.json({error:'Service name already exists.'},{status:409});
    console.error('Owner update service error',e);return NextResponse.json({error:'Unable to update service.'},{status:503});
  }
}
