import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { timingSafeEqual } from 'node:crypto';

export const ADMIN_COOKIE = 'halodesk_admin_v02';
function secret() {
  const value=process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('ADMIN_SESSION_SECRET must be at least 32 characters.');
  return new TextEncoder().encode(value);
}
export function passwordMatches(value:string) {
  const actual=process.env.ADMIN_PASSWORD;
  if (!actual || actual.length < 12) return false;
  const left=Buffer.from(value); const right=Buffer.from(actual);
  return left.length===right.length && timingSafeEqual(left,right);
}
export async function makeToken(){
  return await new SignJWT({role:'platform_admin'}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('12h').sign(secret());
}
export async function isAdmin(){
  try{
    const token=(await cookies()).get(ADMIN_COOKIE)?.value;
    if(!token) return false;
    const {payload}=await jwtVerify(token,secret(),{algorithms:['HS256']});
    return payload.role==='platform_admin';
  }catch{return false;}
}
