import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {apiError,noStore} from '@/lib/api-errors';
import {requireSameOrigin} from '@/lib/request-security';
import {facebookOwner} from '@/lib/facebook/owner-access';
import {facebookReadiness} from '@/lib/facebook/config';
import {getPreview} from '@/lib/preview-session';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const owner=await facebookOwner(),config=facebookReadiness();
 if(!config.ready)return NextResponse.json({configured:false,connected:false,pages:[],identityLinked:false,reviewedPreview:null},{headers:noStore});
 const sql=db();const identities=await sql`SELECT id,revoked_at FROM owner_oauth_identities WHERE owner_user_id=${owner.id} AND provider='facebook'`;
 const connections=await sql`SELECT expires_at FROM owner_facebook_connections WHERE owner_user_id=${owner.id} AND expires_at>now()`;
 const pages=await sql`SELECT p.page_id AS id,p.name,p.category FROM owner_facebook_pages p JOIN owner_oauth_identities i ON i.owner_user_id=p.owner_user_id WHERE p.owner_user_id=${owner.id} AND p.expires_at>now() AND i.provider='facebook' AND i.revoked_at IS NULL ORDER BY p.name LIMIT 250`;
 let reviewedPreview=null;
 try{const s=await getPreview(req);if(s.owner_user_id===owner.id&&s.facebook_page_id&&s.reviewed)reviewedPreview={revision:s.revision,name:s.draft.business.name||'',hasWorkspace:!!s.workspace_business_id};}catch{}
 return NextResponse.json({configured:true,identityLinked:identities.length>0&&!identities[0].revoked_at,connected:connections.length>0,pages,reviewedPreview},{headers:noStore});
}catch(e){return apiError(e);}}
export async function DELETE(req:Request){try{
 requireSameOrigin(req);const owner=await facebookOwner(),sql=db();
 await sql.transaction([
  sql`DELETE FROM business_channels WHERE connected_owner_id=${owner.id} AND provider IN ('messenger','instagram')`,
  sql`DELETE FROM owner_facebook_connections WHERE owner_user_id=${owner.id}`,
  sql`DELETE FROM preview_sessions WHERE owner_user_id=${owner.id} AND facebook_page_id IS NOT NULL`,
  sql`DELETE FROM facebook_oauth_transactions WHERE owner_user_id=${owner.id}`
 ]);
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
