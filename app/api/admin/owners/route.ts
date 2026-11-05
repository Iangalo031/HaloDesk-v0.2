import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { hashPassword, normalizeEmail, sameOrigin, validPassword } from '@/lib/owner-auth';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!await isAdmin())return NextResponse.json({error:'Platform admin required.'},{status:401});
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  try{
    const body=await boundedJson(req), action=String(body.action||'create');
    const email=normalizeEmail(body.email),slug=String(body.slug||''),ownerId=typeof body.ownerId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.ownerId)?body.ownerId:null;
    if((!email&&!(action==='assign'&&ownerId))||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return NextResponse.json({error:'Invalid owner email/account ID or business.'},{status:400});
    const sql=db();
    if(action==='assign'){
      const result=await sql`INSERT INTO business_memberships(owner_user_id,business_id,role)
        SELECT u.id,b.id,'owner' FROM owner_users u CROSS JOIN businesses b WHERE ((${ownerId}::uuid IS NOT NULL AND u.id=${ownerId}::uuid) OR (${ownerId}::uuid IS NULL AND u.email=${email})) AND u.active=true AND b.slug=${slug}
        ON CONFLICT(owner_user_id,business_id) DO UPDATE SET active=true WHERE business_memberships.active=false RETURNING owner_user_id`;
      if(!result.length)return NextResponse.json({error:'User or business not found, or already assigned.'},{status:404});
      return NextResponse.json({ok:true});
    }
    if(action!=='create')return NextResponse.json({error:'Unknown action.'},{status:400});
    const displayName=String(body.displayName||'').trim();
    if(displayName.length<2||displayName.length>100||!validPassword(body.temporaryPassword))return NextResponse.json({error:'Provide owner name and temporary password (12–128 characters).'}, {status:400});
    const hashed=await hashPassword(body.temporaryPassword);
    const result=await sql`WITH target AS (SELECT id FROM businesses WHERE slug=${slug}),
      created AS (INSERT INTO owner_users(email,display_name,password_hash,force_password_change)
        SELECT ${email},${displayName},${hashed},true FROM target RETURNING id),
      linked AS (INSERT INTO business_memberships(owner_user_id,business_id,role)
        SELECT created.id,target.id,'owner' FROM created CROSS JOIN target RETURNING owner_user_id)
      SELECT owner_user_id FROM linked`;
    if(!result.length)return NextResponse.json({error:'Business not found.'},{status:404});
    return NextResponse.json({ok:true});
  }catch(e:unknown){
    if(typeof e==='object'&&e!==null&&'code'in e&&(e as {code:string}).code==='23505')return NextResponse.json({error:'Owner email already exists. Use Assign existing owner.'},{status:409});
    console.error('Owner provision error',e);return NextResponse.json({error:'Unable to provision owner. Run v0.2 migration first.'},{status:503});
  }
}
export async function DELETE(req:Request){
  if(!await isAdmin())return NextResponse.json({error:'Platform admin required.'},{status:401});
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  try{
    const body=await boundedJson(req),email=normalizeEmail(body.email),slug=String(body.slug||''),ownerId=typeof body.ownerId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.ownerId)?body.ownerId:null;
    if((!email&&!ownerId)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return NextResponse.json({error:'Invalid owner email/account ID or business.'},{status:400});
    const sql=db();
    const removed=await sql`UPDATE business_memberships m SET active=false FROM owner_users u,businesses b
      WHERE m.owner_user_id=u.id AND m.business_id=b.id AND m.active=true AND ((${ownerId}::uuid IS NOT NULL AND u.id=${ownerId}::uuid) OR (${ownerId}::uuid IS NULL AND u.email=${email})) AND b.slug=${slug} RETURNING m.owner_user_id`;
    return removed.length?NextResponse.json({ok:true}):NextResponse.json({error:'Owner is not assigned to this business.'},{status:404});
  }catch(e){console.error('Owner access revoke error',e);return NextResponse.json({error:'Unable to revoke owner access.'},{status:503});}
}
