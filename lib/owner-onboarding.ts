import {randomUUID} from 'node:crypto';
import {db} from './db';
import type {OwnerUser} from './owner-auth';
import {RequestError} from './request-security';

export const publicSignupEnabled=()=>process.env.HALODESK_PUBLIC_SIGNUP_ENABLED==='true';

export async function createTrialWorkspace(owner:OwnerUser,name:string,category:string,timezone:string){
  if(owner.force_password_change)throw new RequestError('Complete your password setup first.',409);
  if(name.length<2||name.length>100||category.length<2||category.length>80||timezone.length>80)throw new RequestError('Enter your business name, category, and timezone.');
  try{new Intl.DateTimeFormat('en',{timeZone:timezone});}catch{throw new RequestError('Choose a valid timezone.');}
  const id=randomUUID(),slug='business-'+randomUUID();
  // Lock the owner before granting their single self-serve trial. The claim survives workspace deletion.
  const rows=await db()`WITH eligible AS (
    SELECT id FROM owner_users WHERE id=${owner.id} AND active=true AND token_version=${owner.token_version}
      AND force_password_change=false FOR UPDATE
  ), grant_trial AS (
    INSERT INTO owner_trial_workspaces(owner_user_id,business_id) SELECT id,${id} FROM eligible ON CONFLICT DO NOTHING RETURNING owner_user_id
  ), created AS (
    INSERT INTO businesses(id,slug,name,category,timezone,open_days,hours_verified,instructions)
    SELECT ${id},${slug},${name},${category},${timezone},'{}'::smallint[],false,'Be polite, concise, and helpful.' FROM grant_trial RETURNING id,slug
  ), membership AS (
    INSERT INTO business_memberships(owner_user_id,business_id,role) SELECT ${owner.id},id,'owner' FROM created
  ), allowance AS (
    INSERT INTO business_entitlements(business_id,plan,status,trial_ends_at) SELECT id,'free','trial',now()+interval '14 days' FROM created
  ) SELECT slug FROM created`;
  if(!rows.length)throw new RequestError('Your account already has a trial workspace. Open it from My businesses.',409,'TRIAL_ALREADY_USED');
  return String(rows[0].slug);
}
