import {db} from './db';
import {hashToken,RequestError} from './request-security';
import type {PreviewDraft} from './preview-catalog';
import {getOwner} from './owner-auth';
import {isReceptionistProfile, receptionistProfiles, suggestReceptionistProfile} from './receptionist-style';
import {ownerPreviewTestEnabled} from './preview-config';
export const PREVIEW_COOKIE='halodesk_preview';
type PreviewMessage={role:'user'|'assistant';content:string;shopping?:unknown};
export type PreviewSession={id:string;draft:PreviewDraft;sources:string[];excerpt:string;reviewed:boolean;revision:number;messages:PreviewMessage[];requests:number;expires_at:string;owner_user_id?:string|null;facebook_page_id?:string|null;workspace_business_id?:string|null};
function previewHash(request:Request) {
 const cookie=request.headers.get('cookie')||'';
 const token=cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(PREVIEW_COOKIE+'='))?.slice(PREVIEW_COOKIE.length+1)||'';
 if(!/^[a-f0-9]{64}$/.test(token))throw new RequestError('Start a new website or file preview.',401,'PREVIEW_EXPIRED');
 return hashToken(token);
}
async function verifyOwner(session:Pick<PreviewSession,'owner_user_id'>) {
 if(session.owner_user_id){const owner=await getOwner();if(!owner||owner.force_password_change||owner.id!==session.owner_user_id)throw new RequestError('Sign in to the owner account that created this preview.',403,'PREVIEW_OWNER_REQUIRED');}
}
export async function getPreviewAccess(request:Request) {
 const [session]=await db()`SELECT id,reviewed,revision,to_jsonb(p)->>'owner_user_id' AS owner_user_id
  FROM preview_sessions p WHERE token_hash=${previewHash(request)} AND expires_at>now() LIMIT 1`;
 if(!session)throw new RequestError('Your preview expired. Import the source again.',401,'PREVIEW_EXPIRED');
 await verifyOwner(session);
 return session as Pick<PreviewSession,'id'|'reviewed'|'revision'|'owner_user_id'>;
}
export async function getPreview(request:Request,compact=false):Promise<PreviewSession>{
 const sql=db();const rows=await sql`SELECT id,CASE WHEN ${compact} THEN halodesk_catalog_draft(draft) ELSE draft END AS draft,
  CASE WHEN ${compact} THEN '[]'::jsonb ELSE sources END AS sources,CASE WHEN ${compact} THEN '' ELSE excerpt END AS excerpt,reviewed,revision,messages,requests,expires_at,
  to_jsonb(p)->>'owner_user_id' AS owner_user_id,to_jsonb(p)->>'facebook_page_id' AS facebook_page_id,to_jsonb(p)->>'workspace_business_id' AS workspace_business_id
  FROM preview_sessions p WHERE token_hash=${previewHash(request)} AND expires_at>now() LIMIT 1`;
 if(!rows.length)throw new RequestError('Your preview expired. Import the source again.',401,'PREVIEW_EXPIRED');
 const session=rows[0] as PreviewSession;
 await verifyOwner(session);
 return session;
}
function suggestedQuestions(draft:PreviewDraft){
 const products=draft.products??[],questions:string[]=[];
 if(products.length){
  questions.push('What products do you have?');
  const options=products.flatMap(product=>(product.variants??[]).filter(variant=>variant.size||variant.color).map(variant=>({product,variant})));
  const match=options.find(({variant})=>variant.size&&variant.color)??options[0];
  if(match){
   const {product,variant}=match;
   questions.push(`Do you have ${product.name} in ${[variant.size,variant.color].filter(Boolean).join(' and ')}?`);
  }else{
   const sized=products.find(product=>product.details?.sizes.length);
   if(sized)questions.push(`What sizes are listed for ${sized.name}?`);
  }
  const returns=draft.faqs.find(faq=>/\b(?:return|returns|exchange|refund)\b/i.test(faq.question));
  if(returns)questions.push(returns.question);
  else if(products.some(product=>product.bestseller))questions.push('Which products have a Bestseller badge?');
 }
 if(draft.services.length)questions.push('What services do you offer?');
 if(draft.websiteFacts?.some(fact=>fact.kind==='email'||fact.kind==='phone'))questions.push('How can I contact you?');
 if(draft.websiteFacts?.some(fact=>fact.kind==='on_location'))questions.push('Do you offer home or on-location service?');
 if(draft.business.open_time&&draft.business.close_time&&draft.business.open_days.length)questions.push('What are your opening hours?');
 for(const faq of draft.faqs)if(!questions.includes(faq.question)&&faq.question.length<=100)questions.push(faq.question);
 return questions.slice(0,3);
}
export function previewReceptionistProfile(draft: PreviewDraft) {
 return isReceptionistProfile(draft.receptionistProfile) ? draft.receptionistProfile : suggestReceptionistProfile(draft);
}

export function publicPreview(s: PreviewSession) {
 const profile = previewReceptionistProfile(s.draft);
 return {
  draft: s.draft, sources: s.sources, excerpt: s.excerpt, reviewed: s.reviewed,
  revision: s.revision, expires_at: s.expires_at,
  receptionist_profile: profile, receptionist_profile_label: receptionistProfiles[profile].label,
  ...(s.reviewed ? {suggested_questions: suggestedQuestions(s.draft)} : {}),
  ...(s.owner_user_id&&!s.facebook_page_id&&ownerPreviewTestEnabled()?{test_mode:true}:{}),
  ...(s.facebook_page_id ? {source_provider: 'facebook', has_workspace: !!s.workspace_business_id} : {}),
 };
}
