import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {db,type Business} from '@/lib/db';
import {apiError,noStore} from '@/lib/api-errors';
import {boundedJson,rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {facebookOwner} from '@/lib/facebook/owner-access';
import {getPreview} from '@/lib/preview-session';
import {detectConflicts,validateImport} from '@/lib/import-engine';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 requireSameOrigin(req);const owner=await facebookOwner(),body=await boundedJson(req,8000),preview=await getPreview(req);
 if(preview.owner_user_id!==owner.id||!preview.facebook_page_id||!preview.reviewed||body.confirmed!==true||body.revision!==preview.revision)throw new RequestError('Review your latest Facebook import before creating its business workspace.',409);
 const sql=db();
 if(preview.workspace_business_id){const rows=await sql`SELECT b.slug FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE b.id=${preview.workspace_business_id} AND m.owner_user_id=${owner.id} AND m.active=true`;if(rows.length)return NextResponse.json({slug:rows[0].slug,existing:true},{headers:noStore});throw new RequestError('Workspace access changed.',403);}
 const name=typeof body.name==='string'?body.name.trim():'',timezone=typeof body.timezone==='string'?body.timezone:'';
 if(name.length<2||name.length>100||timezone.length>80)throw new RequestError('Provide a business name and timezone.');
 try{new Intl.DateTimeFormat('en',{timeZone:timezone});}catch{throw new RequestError('Choose a valid business timezone.');}
 await rateLimit('facebook-workspace:'+owner.id,5);
 const id=randomUUID(),slug='business-'+randomUUID(),draft=validateImport(preview.draft);draft.business.name=name;
 const business={id,slug,name,category:'General services',description:'',instructions:'',timezone,open_time:'09:00',close_time:'17:00',open_days:[],active:true,hours_verified:false,ai_tier:'default'} as Business;
 const questions=await detectConflicts(business,draft);
 // Single statement: creation, tenant membership, free usage limits, and staged review succeed together.
 const result=await sql`WITH target AS (
   SELECT p.id FROM preview_sessions p JOIN owner_users u ON u.id=p.owner_user_id
   WHERE p.id=${preview.id} AND p.owner_user_id=${owner.id} AND p.reviewed=true AND p.revision=${preview.revision} AND p.expires_at>now() AND p.workspace_business_id IS NULL AND (p.busy_until IS NULL OR p.busy_until<now()) AND u.active=true AND u.token_version=${owner.token_version} FOR UPDATE OF p
  ), trial AS (
   INSERT INTO owner_trial_workspaces(owner_user_id,business_id) SELECT ${owner.id},${id} FROM target ON CONFLICT DO NOTHING RETURNING owner_user_id
  ), created AS (
   INSERT INTO businesses(id,slug,name,category,timezone,open_days,hours_verified) SELECT ${id},${slug},${name},'General services',${timezone},'{}'::smallint[],false FROM trial RETURNING id,slug
  ), membership AS (
   INSERT INTO business_memberships(owner_user_id,business_id,role) SELECT ${owner.id},id,'owner' FROM created RETURNING business_id
  ), allowance AS (
   INSERT INTO business_entitlements(business_id,plan,status,trial_ends_at) SELECT id,'free','trial',now()+interval '14 days' FROM created RETURNING business_id
  ), staged AS (
   INSERT INTO import_jobs(business_id,owner_user_id,filename,draft,questions)
   SELECT id,${owner.id},'Reviewed Facebook Page',${JSON.stringify(draft)}::jsonb,${JSON.stringify(questions)}::jsonb FROM created RETURNING id
  ), marked AS (
   UPDATE preview_sessions p SET workspace_business_id=created.id FROM created,target WHERE p.id=target.id RETURNING p.id
  ) SELECT slug FROM created`;
 if(!result.length)throw new RequestError('Your trial was already created or this preview changed. Open My businesses or refresh your latest review.',409);
 return NextResponse.json({slug:result[0].slug,existing:false},{headers:noStore});
}catch(e){return apiError(e);}}
