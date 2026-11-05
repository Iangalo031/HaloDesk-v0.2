import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getOwner, hashPassword, makeOwnerToken, OWNER_COOKIE, ownerCookieOptions, sameOrigin, validPassword, verifyPassword } from '@/lib/owner-auth';
export const runtime='nodejs';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  const owner=await getOwner();
  if(!owner)return NextResponse.json({error:'Please sign in again.'},{status:401});
  if(!owner.password_hash)return NextResponse.json({error:'This account signs in with Facebook. No HaloDesk password is enabled.'},{status:400});
  try{
    const body=await boundedJson(req);
    const current=body.currentPassword,next=body.newPassword;
    if(!validPassword(next)||typeof current!=='string'||current.length>512 || next===current) return NextResponse.json({error:'Use a different new password with 12–128 characters.'},{status:400});
    if(!await verifyPassword(current,owner.password_hash))return NextResponse.json({error:'Current password is incorrect.'},{status:401});
    const hashed=await hashPassword(next),sql=db();
    const updated=await sql`UPDATE owner_users SET password_hash=${hashed},force_password_change=false,token_version=token_version+1,updated_at=now() WHERE id=${owner.id} AND token_version=${owner.token_version} AND active=true RETURNING id,token_version`;
    if(!updated.length)return NextResponse.json({error:'Session changed. Sign in again.'},{status:409});
    const token=await makeOwnerToken({id:String(updated[0].id),token_version:Number(updated[0].token_version)});
    const res=NextResponse.json({ok:true});
    res.cookies.set(OWNER_COOKIE,token,ownerCookieOptions);
    return res;
  }catch(e){console.error('Owner password update error',e);return NextResponse.json({error:'Unable to change password.'},{status:503});}
}
