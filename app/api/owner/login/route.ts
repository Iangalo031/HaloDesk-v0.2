import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { db } from '@/lib/db';
import { makeOwnerToken, normalizeEmail, OWNER_COOKIE, ownerCookieOptions, sameOrigin, verifyPassword } from '@/lib/owner-auth';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  try {
    const body=await boundedJson(req);
    const email=normalizeEmail(body.email),password=body.password;
    if(!email||typeof password!=='string'||password.length>512)return NextResponse.json({error:'Invalid credentials.'},{status:401});
    const sql=db();
    const ip=req.headers.get('x-nf-client-connection-ip')||req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
    const h=(input:string)=>createHmac('sha256',process.env.ADMIN_SESSION_SECRET||'').update(input).digest('hex');
    const ipKey='owner-login-ip:'+h(ip),emailKey='owner-login-account:'+h(email);
    const counts=await sql`WITH a AS (
      INSERT INTO rate_limits(key,bucket,hits) VALUES (${ipKey},date_trunc('hour',now()),1)
      ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits
    ), b AS (
      INSERT INTO rate_limits(key,bucket,hits) VALUES (${emailKey},date_trunc('hour',now()),1)
      ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits
    ) SELECT (SELECT hits FROM a) AS ip_hits,(SELECT hits FROM b) AS email_hits`;
    if(Number(counts[0].ip_hits)>25||Number(counts[0].email_hits)>12)return NextResponse.json({error:'Too many sign-in attempts. Try again later.'},{status:429});
    const rows=await sql`SELECT id,email,display_name,password_hash,token_version,active,force_password_change FROM owner_users WHERE email=${email} LIMIT 1`;
    const owner=rows[0];
    if(!owner||!owner.active||!await verifyPassword(password,String(owner.password_hash)))return NextResponse.json({error:'Invalid credentials.'},{status:401});
    const token=await makeOwnerToken({id:String(owner.id),token_version:Number(owner.token_version)});
    const res=NextResponse.json({ok:true,changePassword:owner.force_password_change});
    res.cookies.set(OWNER_COOKIE,token,ownerCookieOptions);
    return res;
  }catch(e){console.error('Owner sign-in failure',e);return NextResponse.json({error:'Sign-in unavailable. Check the v0.2 migration and environment.'},{status:503});}
}
