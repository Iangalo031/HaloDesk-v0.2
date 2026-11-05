import {boundedJson} from '@/lib/request-security';
import {sameOrigin} from '@/lib/owner-auth';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!await isAdmin()) return NextResponse.json({error:'Unauthorized.'},{status:401});
  try{
    const body=await boundedJson(req);
    const name=String(body.name||'').trim();
    const slug=String(body.slug||'').trim().toLowerCase();
    const category=String(body.category||'General services').trim();
    const description=String(body.description||'').trim();
    const instructions=String(body.instructions||'').trim();
    if(name.length<2||name.length>100||category.length>60||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>65||description.length>1000||instructions.length>2500)
      return NextResponse.json({error:'Please check business name, slug and text limits.'},{status:400});
    const sql=db();
    const business=await sql`INSERT INTO businesses(slug,name,category,description,instructions,hours_verified) VALUES (${slug},${name},${category},${description},${instructions},false) RETURNING id,slug`;
    // Catalog starts empty: only explicitly verified services become bookable.
    return NextResponse.json({ok:true,slug:business[0].slug});
  }catch(e:unknown){
    if(typeof e==='object' && e!==null && 'code' in e && (e as {code:string}).code==='23505') return NextResponse.json({error:'This slug already exists.'},{status:409});
    console.error('Business create error',e);return NextResponse.json({error:'Unable to create business.'},{status:503});
  }
}
