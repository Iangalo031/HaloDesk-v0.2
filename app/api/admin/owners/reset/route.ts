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
    const body=await boundedJson(req),email=normalizeEmail(body.email);
    if(!email||!validPassword(body.temporaryPassword))return NextResponse.json({error:'Provide account email and new temporary password (12–128 characters).'}, {status:400});
    const hashed=await hashPassword(body.temporaryPassword),sql=db();
    const rows=await sql`UPDATE owner_users SET password_hash=${hashed},force_password_change=true,token_version=token_version+1,updated_at=now() WHERE email=${email} RETURNING id`;
    return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Owner account not found.'},{status:404});
  }catch(e){console.error('Owner reset error',e);return NextResponse.json({error:'Password reset failed.'},{status:503});}
}
