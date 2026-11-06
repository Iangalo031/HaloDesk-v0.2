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
    if(body.section==='receptionist'){
      if(typeof body.category!=='string'||typeof body.instructions!=='string'||category.length<2||category.length>60||instructions.length>2500)
        return NextResponse.json({error:'Invalid receptionist settings.'},{status:400});
      const rows=await db()`UPDATE businesses SET category=${category},instructions=${instructions}
        WHERE id=${access.business.id} AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${access.owner.id} AND m.role='owner' AND m.active=true) RETURNING id`;
      return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Business unavailable.'},{status:404});
    }
    const timezone=String(body.timezone||'').trim();
    const open=String(body.open_time||''),close=String(body.close_time||'');
    const days=body.open_days;
    if(name.length<2||name.length>100||category.length<2||category.length>60||description.length>1000||instructions.length>2500||
      !/^\d{2}:\d{2}$/.test(open)||!/^\d{2}:\d{2}$/.test(close)||open>=close||
      !Array.isArray(days)||days.length<1||days.length>7||new Set(days).size!==days.length||!days.every((d:unknown)=>Number.isInteger(d)&&Number(d)>=1&&Number(d)<=7))
      return NextResponse.json({error:'Invalid business settings.'},{status:400});
    try{new Intl.DateTimeFormat('en-US',{timeZone:timezone});}catch{return NextResponse.json({error:'Invalid time zone (e.g. Asia/Manila).'},{status:400});}
    const sql=db(),dayLiteral=`{${days.join(',')}}`;
    const rows=await sql`UPDATE businesses SET hours_verified=true,name=${name},category=${category},description=${description},instructions=${instructions},timezone=${timezone},open_time=${open},close_time=${close},open_days=${dayLiteral}::smallint[]
      WHERE id=${access.business.id} AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=businesses.id AND m.owner_user_id=${access.owner.id} AND m.role='owner') RETURNING id`;
    return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Business unavailable.'},{status:404});
  }catch(e){console.error('Owner business settings error',e);return NextResponse.json({error:'Unable to save settings.'},{status:503});}
}
