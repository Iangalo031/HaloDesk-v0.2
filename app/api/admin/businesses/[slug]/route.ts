import {boundedJson} from '@/lib/request-security';
import {sameOrigin} from '@/lib/owner-auth';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
export const runtime='nodejs';
export async function PATCH(req:Request,{params}:{params:Promise<{slug:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!await isAdmin()) return NextResponse.json({error:'Unauthorized'},{status:401});
  const {slug}=await params;
  try{
    const body=await boundedJson(req);
    const name=String(body.name||'').trim(),category=String(body.category||'').trim(),description=String(body.description||'').trim(),instructions=String(body.instructions||'').trim();
    if(body.section==='receptionist'){
      if(typeof body.category!=='string'||typeof body.instructions!=='string'||category.length<2||category.length>60||instructions.length>2500)
        return NextResponse.json({error:'Invalid receptionist settings.'},{status:400});
      const rows=await db()`UPDATE businesses SET category=${category},instructions=${instructions} WHERE slug=${slug} RETURNING id`;
      return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Business not found.'},{status:404});
    }
    const timezone=String(body.timezone||'').trim();
    const open=String(body.open_time||''),close=String(body.close_time||'');
    const days=body.open_days;
    if(name.length<2||name.length>100||category.length<2||category.length>60||description.length>1000||instructions.length>2500||
      !/^\d{2}:\d{2}$/.test(open)||!/^\d{2}:\d{2}$/.test(close)||open>=close||
      !Array.isArray(days)||days.length<1||days.length>7||new Set(days).size!==days.length||!days.every((d:unknown)=>Number.isInteger(d)&&Number(d)>=1&&Number(d)<=7))
      return NextResponse.json({error:'Invalid business settings.'},{status:400});
    try{new Intl.DateTimeFormat('en-US',{timeZone:timezone});}catch{return NextResponse.json({error:'Invalid time zone (use IANA, e.g. Asia/Manila).'},{status:400});}
    const sql=db();
    // Pass a PostgreSQL SMALLINT[] array literal as a bound parameter, not string-interpolated SQL.
    const dayLiteral=`{${days.join(',')}}`;
    const rows=await sql`UPDATE businesses SET hours_verified=true,name=${name},category=${category},description=${description},instructions=${instructions},timezone=${timezone},open_time=${open},close_time=${close},open_days=${dayLiteral}::smallint[] WHERE slug=${slug} RETURNING id`;
    if(!rows.length) return NextResponse.json({error:'Business not found.'},{status:404});
    return NextResponse.json({ok:true});
  }catch(e){console.error('Update business error',e);return NextResponse.json({error:'Unable to save business.'},{status:503});}
}
