import {isSameOrigin} from './request-security';
import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { db, type Business } from '@/lib/db';

export const OWNER_COOKIE = 'halodesk_owner_session';
const SESSION_SECONDS = 8 * 60 * 60;

export {validPassword,normalizeEmail,hashPassword,verifyPassword} from '@/lib/credentials';
function ownerSecret(): Uint8Array {
  const master=process.env.ADMIN_SESSION_SECRET;
  if (!master || master.length < 32) throw new Error('ADMIN_SESSION_SECRET must be at least 32 characters.');
  return createHash('sha256').update('halodesk-owner-token-v0.2:').update(master).digest();
}
export type OwnerUser = { id:string; email:string|null; display_name:string; password_hash:string|null; token_version:number; active:boolean; force_password_change:boolean };
export async function makeOwnerToken(owner:Pick<OwnerUser,'id'|'token_version'>) {
  // Netlify's CommonJS workers also load this module. Load the ESM dependency on use.
  const {SignJWT}=await import('jose');
  return new SignJWT({ role:'business_owner', version:owner.token_version }).setSubject(owner.id).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime(`${SESSION_SECONDS}s`).sign(ownerSecret());
}
export const ownerCookieOptions = { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'strict' as const, path:'/', maxAge:SESSION_SECONDS };
export async function getOwner(): Promise<OwnerUser|null> {
  try {
    const token=(await cookies()).get(OWNER_COOKIE)?.value;
    if(!token) return null;
    const {jwtVerify}=await import('jose');
    const {payload}=await jwtVerify(token,ownerSecret(),{algorithms:['HS256']});
    if(payload.role!=='business_owner' || typeof payload.sub!=='string' || !/^[0-9a-f-]{36}$/i.test(payload.sub) || typeof payload.version!=='number') return null;
    const sql=db();
    const users=await sql`SELECT id,email,display_name,password_hash,token_version,active,force_password_change FROM owner_users WHERE id=${payload.sub} AND active=true LIMIT 1`;
    const user=users[0] as OwnerUser|undefined;
    return user && Number(user.token_version)===payload.version ? user : null;
  } catch { return null; }
}
export async function ownerBusiness(slug:string):Promise<{owner:OwnerUser;business:Business}|null>{
  const owner=await getOwner();
  if(!owner || owner.force_password_change || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const sql=db();
  const rows=await sql`SELECT b.* FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE m.owner_user_id=${owner.id} AND m.role='owner' AND m.active=true AND b.slug=${slug} LIMIT 1`;
  return rows.length ? {owner,business:rows[0] as Business} : null;
}
export function sameOrigin(request:Request):boolean {
  return isSameOrigin(request);
}
