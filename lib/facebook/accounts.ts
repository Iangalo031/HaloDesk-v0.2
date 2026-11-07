import {randomUUID} from 'node:crypto';
import {db} from '../db';
import {RequestError} from '../request-security';
import type {OwnerUser} from '../owner-auth';
import type {FacebookProfile} from './graph';
import {sealFacebookToken} from './token-crypto';
import {managedFacebookPages} from './graph';
export type InitiatingOwner={id:string;version:number}|null;
export async function resolveFacebookOwner(profile:FacebookProfile,initiator:InitiatingOwner):Promise<{owner:OwnerUser;identityId:string}>{
 const sql=db();
 const existing=await sql`SELECT i.id AS identity_id,u.* FROM owner_oauth_identities i JOIN owner_users u ON u.id=i.owner_user_id WHERE i.provider='facebook' AND i.provider_subject=${profile.id} LIMIT 1`;
 if(existing.length){
  const owner=existing[0] as OwnerUser&{identity_id:string};
  if(!owner.active||initiator&&(owner.id!==initiator.id||owner.token_version!==initiator.version||owner.force_password_change))throw new RequestError('Facebook account does not match this owner.',409,'FACEBOOK_ACCOUNT_CONFLICT');
  await sql`UPDATE owner_oauth_identities SET last_login_at=now(),revoked_at=NULL WHERE id=${owner.identity_id}`;
  return {owner,identityId:owner.identity_id};
 }
 if(initiator){
  const owners=await sql`SELECT * FROM owner_users WHERE id=${initiator.id} AND token_version=${initiator.version} AND active=true AND force_password_change=false`;
  if(!owners.length)throw new RequestError('Owner session changed. Sign in again.',401,'FACEBOOK_OWNER_UNAVAILABLE');
  try{
   const rows=await sql`INSERT INTO owner_oauth_identities(owner_user_id,provider,provider_subject)
    SELECT id,'facebook',${profile.id} FROM owner_users WHERE id=${initiator.id} AND token_version=${initiator.version} AND active=true AND force_password_change=false RETURNING id`;
   if(!rows.length)throw new RequestError('Owner session changed.',401,'FACEBOOK_OWNER_UNAVAILABLE');
   return {owner:owners[0] as OwnerUser,identityId:String(rows[0].id)};
  }catch(e){if(e instanceof RequestError)throw e;throw new RequestError('This Facebook identity or owner is already linked. Use the matching account.',409,'FACEBOOK_ACCOUNT_CONFLICT');}
 }
 // Email is contact metadata, NEVER proof that an existing owner should be linked.
 if(profile.email&&(await sql`SELECT id FROM owner_users WHERE email=${profile.email} LIMIT 1`).length)
  throw new RequestError('Sign in to the existing HaloDesk account before linking Facebook.',409,'FACEBOOK_LINK_REQUIRED');
 const ownerId=randomUUID(),identityId=randomUUID();
 try{
  const results=await sql.transaction([
   sql`INSERT INTO owner_users(id,email,display_name,password_hash,force_password_change) VALUES(${ownerId},${profile.email},${profile.name},NULL,false) RETURNING *`,
   sql`INSERT INTO owner_oauth_identities(id,owner_user_id,provider,provider_subject) VALUES(${identityId},${ownerId},'facebook',${profile.id}) RETURNING id`
  ]);
  return {owner:results[0][0] as OwnerUser,identityId};
 }catch(e){
  // A concurrent first login may have created this SAME verified subject. It must not create an orphan owner.
  const raced=await sql`SELECT i.id AS identity_id,u.* FROM owner_oauth_identities i JOIN owner_users u ON u.id=i.owner_user_id WHERE i.provider='facebook' AND i.provider_subject=${profile.id} AND u.active=true LIMIT 1`;
  if(raced.length)return {owner:raced[0] as OwnerUser,identityId:String(raced[0].identity_id)};
  if(typeof e==='object'&&e!==null&&'code' in e&&e.code==='23505')throw new RequestError('Sign in to your existing owner account before linking Facebook.',409,'FACEBOOK_LINK_REQUIRED');
  throw e;
 }
}
export async function storeFacebookPageAccess(owner:OwnerUser,identityId:string,profile:FacebookProfile,token:string){
 if(owner.force_password_change)throw new RequestError('Complete your existing owner password setup first.',409,'FACEBOOK_OWNER_UNAVAILABLE');
 if(!['pages_show_list','pages_read_engagement'].every(scope=>profile.scopes.includes(scope)))throw new RequestError('Reconnect Facebook and grant the required Page permissions.',422,'FACEBOOK_PERMISSION_REQUIRED');
 const result=await managedFacebookPages(token),sql=db();
 const userCiphertext=sealFacebookToken(token,owner.id+':user');
 const queries=[
  sql`INSERT INTO owner_facebook_connections(owner_user_id,identity_id,user_token_encrypted,expires_at,scopes)
   SELECT u.id,i.id,${userCiphertext},${profile.expiresAt.toISOString()},${profile.scopes}::text[] FROM owner_users u JOIN owner_oauth_identities i ON i.owner_user_id=u.id
   WHERE u.id=${owner.id} AND u.active=true AND u.token_version=${owner.token_version} AND i.id=${identityId} AND i.revoked_at IS NULL
   ON CONFLICT(owner_user_id) DO UPDATE SET identity_id=EXCLUDED.identity_id,user_token_encrypted=EXCLUDED.user_token_encrypted,expires_at=EXCLUDED.expires_at,scopes=EXCLUDED.scopes,connected_at=now() RETURNING owner_user_id`,
  sql`DELETE FROM owner_facebook_pages WHERE owner_user_id=${owner.id} AND EXISTS(SELECT 1 FROM owner_facebook_connections c WHERE c.owner_user_id=${owner.id} AND c.user_token_encrypted=${userCiphertext})`
 ];
 for(const page of result.pages)queries.push(sql`INSERT INTO owner_facebook_pages(owner_user_id,page_id,name,category,page_token_encrypted,expires_at)
  SELECT c.owner_user_id,${page.id},${page.name},${page.category},${sealFacebookToken(page.access_token,owner.id+':page:'+page.id)},${profile.expiresAt.toISOString()} FROM owner_facebook_connections c
  JOIN owner_users u ON u.id=c.owner_user_id JOIN owner_oauth_identities i ON i.id=c.identity_id
  WHERE c.owner_user_id=${owner.id} AND c.identity_id=${identityId} AND c.user_token_encrypted=${userCiphertext} AND c.expires_at>now() AND u.active=true AND u.token_version=${owner.token_version} AND i.revoked_at IS NULL RETURNING page_id`);
 const stored=await sql.transaction(queries);
 if(!stored[0].length)throw new RequestError('Owner authorization changed. Sign in again.',401,'FACEBOOK_OWNER_UNAVAILABLE');
 return {count:result.pages.length,partial:result.partial};
}
export async function revokeFacebookSubject(subject:string,eventHash:string){
 const sql=db();
 // Keep business records and memberships. Invalidate sessions and remove all provider tokens.
 // Receipt and revocation commit together. A repeated old webhook cannot revoke a later reconnect.
 await sql`WITH receipt AS(INSERT INTO facebook_deauth_receipts(event_hash) VALUES(${eventHash}) ON CONFLICT DO NOTHING RETURNING event_hash),
  affected AS(SELECT owner_user_id FROM owner_oauth_identities WHERE provider='facebook' AND provider_subject=${subject} AND EXISTS(SELECT 1 FROM receipt)),
  sessions AS(UPDATE owner_users SET token_version=token_version+1,updated_at=now() WHERE id IN(SELECT owner_user_id FROM affected) AND id IN(SELECT owner_user_id FROM owner_oauth_identities WHERE provider='facebook' AND provider_subject=${subject} AND revoked_at IS NULL) RETURNING id),
  connections AS(DELETE FROM owner_facebook_connections WHERE owner_user_id IN(SELECT owner_user_id FROM affected) RETURNING owner_user_id),
  channels AS(DELETE FROM business_channels WHERE connected_owner_id IN(SELECT owner_user_id FROM affected) OR meta_subject=${subject} RETURNING id),
  previews AS(DELETE FROM preview_sessions WHERE facebook_page_id IS NOT NULL AND owner_user_id IN(SELECT owner_user_id FROM affected) RETURNING id),
  flows AS(DELETE FROM facebook_oauth_transactions WHERE owner_user_id IN(SELECT owner_user_id FROM affected) RETURNING state_hash)
  UPDATE owner_oauth_identities SET revoked_at=now() WHERE provider='facebook' AND provider_subject=${subject} AND EXISTS(SELECT 1 FROM receipt)`;
}
