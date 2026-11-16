import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ownerBusiness, sameOrigin } from '@/lib/owner-auth';
export const runtime='nodejs';
export async function PATCH(req:Request,{params}:{params:Promise<{slug:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)return NextResponse.json({error:'Not authorized for this business.'},{status:403});
  try{
    const body=await boundedJson(req);
    const name=String(body.name||'').trim(),category=String(body.category||'').trim(),description=String(body.description||'').trim(),instructions=String(body.instructions||'').trim();
    const sql=db(),id=access.business.id,revision=access.business.brain_revision??0;
    if(body.revision!==undefined&&body.revision!==revision)
      return NextResponse.json({error:'Business information changed. Refresh the page and try again.'},{status:409});
    if(body.section==='profile'){
      if(typeof body.name!=='string'||typeof body.category!=='string'||typeof body.description!=='string'||
        name.length<2||name.length>100||category.length<2||category.length>60||description.length>1000)
        return NextResponse.json({error:'Enter a valid business name, category, and description.'},{status:400});
      const rows=await sql`UPDATE businesses SET name=${name},category=${category},description=${description}
        WHERE id=${id} AND brain_revision=${revision}
        AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${access.owner.id}
          AND m.role='owner' AND m.active) RETURNING id`;
      return saved(rows);
    }
    if(body.section==='receptionist'){
      if(typeof body.instructions!=='string'||instructions.length>2500||
        (body.category!==undefined&&(typeof body.category!=='string'||category.length<2||category.length>60)))
        return NextResponse.json({error:'Invalid receptionist settings.'},{status:400});
      const rows=await sql`UPDATE businesses SET category=COALESCE(${body.category===undefined?null:category},category),instructions=${instructions}
        WHERE id=${id} AND brain_revision=${revision}
        AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${access.owner.id}
          AND m.role='owner' AND m.active) RETURNING id`;
      return saved(rows);
    }
    const timezone=String(body.timezone||'').trim();
    const open=String(body.open_time||''),close=String(body.close_time||'');
    const days=body.open_days;
    const hoursOnly=body.section==='hours';
    if((!hoursOnly&&(name.length<2||name.length>100||category.length<2||category.length>60||description.length>1000||instructions.length>2500))||
      !timezone||!/^([01]\d|2[0-3]):[0-5]\d$/.test(open)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(close)||open>=close||
      !Array.isArray(days)||days.length<1||days.length>7||new Set(days).size!==days.length||!days.every((d:unknown)=>Number.isInteger(d)&&Number(d)>=1&&Number(d)<=7))
      return NextResponse.json({error:'Invalid business settings.'},{status:400});
    try{new Intl.DateTimeFormat('en-US',{timeZone:timezone});}catch{return NextResponse.json({error:'Invalid time zone (e.g. Asia/Manila).'},{status:400});}
    const dayLiteral=`{${days.join(',')}}`;
    const rows=await sql`UPDATE businesses SET hours_verified=true,
      name=COALESCE(${hoursOnly?null:name},name),category=COALESCE(${hoursOnly?null:category},category),
      description=COALESCE(${hoursOnly?null:description},description),instructions=COALESCE(${hoursOnly?null:instructions},instructions),
      timezone=${timezone},open_time=${open},close_time=${close},open_days=${dayLiteral}::smallint[]
      WHERE id=${id} AND brain_revision=${revision}
      AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${access.owner.id}
        AND m.role='owner' AND m.active) RETURNING id`;
    return saved(rows);
  }catch(e){console.error('Owner business settings error',e);return NextResponse.json({error:'Unable to save settings.'},{status:503});}
}
function saved(rows:unknown[]){
  return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Business information changed. Refresh the page and try again.'},{status:409});
}
