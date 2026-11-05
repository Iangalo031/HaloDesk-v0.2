import {NextResponse} from 'next/server';
import {randomBytes} from 'node:crypto';
import {db,type Business} from '@/lib/db';
import {boundedJson,hashToken,rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {apiError,noStore} from '@/lib/api-errors';
import {facebookOwner} from '@/lib/facebook/owner-access';
import {facebookConfig} from '@/lib/facebook/config';
import {openFacebookToken} from '@/lib/facebook/token-crypto';
import {facebookBusinessSource} from '@/lib/facebook/graph';
import {structureImport} from '@/lib/import-engine';
import {PREVIEW_COOKIE,publicPreview} from '@/lib/preview-session';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function POST(req:Request){try{
 requireSameOrigin(req);const owner=await facebookOwner();facebookConfig();
 const body=await boundedJson(req,8000);
 if(body.consent!==true||typeof body.pageId!=='string'||!/^\d{1,40}$/.test(body.pageId))throw new RequestError('Choose your authorized Page and confirm AI analysis.');
 if(!process.env.OPENAI_API_KEY?.trim())throw new RequestError('Business analysis needs the server AI setup. Your Facebook owner sign-in is connected.',503,'PREVIEW_NOT_CONFIGURED');
 const sql=db();const rows=await sql`SELECT p.page_id,p.name,p.page_token_encrypted FROM owner_facebook_pages p JOIN owner_facebook_connections c ON c.owner_user_id=p.owner_user_id JOIN owner_oauth_identities i ON i.id=c.identity_id
  WHERE p.owner_user_id=${owner.id} AND p.page_id=${body.pageId} AND p.expires_at>now() AND c.expires_at>now() AND i.revoked_at IS NULL LIMIT 1`;
 if(!rows.length)throw new RequestError('Choose a Page authorized for your account, or reconnect Facebook.',403,'FACEBOOK_RECONNECT_REQUIRED');
 await rateLimit('facebook-import-owner:'+owner.id,5);await rateLimit('preview-global',Number(process.env.HALODESK_PREVIEW_HOURLY_LIMIT)||30);
 const source=await facebookBusinessSource(body.pageId,openFacebookToken(rows[0].page_token_encrypted,owner.id+':page:'+body.pageId));
 const draft=await structureImport({name:source.name,category:'Business; source facts only',ai_tier:'default'} as Business,source.text);
 draft.warnings.push(...source.warnings,'This private Facebook import is tied to your HaloDesk owner account. Verify every fact before using it.');
 const token=randomBytes(32).toString('hex');
 await sql`DELETE FROM preview_sessions WHERE id IN(SELECT id FROM preview_sessions WHERE expires_at<now() LIMIT 100)`;
 const sessions=await sql`INSERT INTO preview_sessions(token_hash,owner_user_id,facebook_page_id,draft,sources,excerpt)
  VALUES(${hashToken(token)},${owner.id},${body.pageId},${JSON.stringify(draft)}::jsonb,${JSON.stringify([source.source])}::jsonb,${source.text}) RETURNING *`;
 const response=NextResponse.json(publicPreview(sessions[0] as any),{headers:noStore});
 response.cookies.set(PREVIEW_COOKIE,token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:3600});return response;
}catch(e){return apiError(e);}}
