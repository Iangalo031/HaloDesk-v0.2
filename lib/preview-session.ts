import {db} from './db';
import {hashToken,RequestError} from './request-security';
import type {PreviewDraft} from './preview-catalog';
import {getOwner} from './owner-auth';
export const PREVIEW_COOKIE='halodesk_preview';
export type PreviewSession={id:string;draft:PreviewDraft;sources:string[];excerpt:string;reviewed:boolean;revision:number;messages:{role:'user'|'assistant';content:string}[];requests:number;expires_at:string;owner_user_id?:string|null;facebook_page_id?:string|null;workspace_business_id?:string|null};
export async function getPreview(request:Request):Promise<PreviewSession>{
 const cookie=request.headers.get('cookie')||'';
 const token=cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(PREVIEW_COOKIE+'='))?.slice(PREVIEW_COOKIE.length+1)||'';
 if(!/^[a-f0-9]{64}$/.test(token))throw new RequestError('Start a new website or file preview.',401,'PREVIEW_EXPIRED');
 const sql=db();const rows=await sql`SELECT id,draft,sources,excerpt,reviewed,revision,messages,requests,expires_at,
  to_jsonb(p)->>'owner_user_id' AS owner_user_id,to_jsonb(p)->>'facebook_page_id' AS facebook_page_id,to_jsonb(p)->>'workspace_business_id' AS workspace_business_id
  FROM preview_sessions p WHERE token_hash=${hashToken(token)} AND expires_at>now() LIMIT 1`;
 if(!rows.length)throw new RequestError('Your preview expired. Import the source again.',401,'PREVIEW_EXPIRED');
 const session=rows[0] as PreviewSession;
 if(session.owner_user_id){const owner=await getOwner();if(!owner||owner.force_password_change||owner.id!==session.owner_user_id)throw new RequestError('Sign in to the owner account that created this preview.',403,'PREVIEW_OWNER_REQUIRED');}
 return session;
}
export function publicPreview(s:PreviewSession){return {draft:s.draft,sources:s.sources,excerpt:s.excerpt,reviewed:s.reviewed,revision:s.revision,expires_at:s.expires_at,...(s.facebook_page_id?{source_provider:'facebook',has_workspace:!!s.workspace_business_id}:{})};}
