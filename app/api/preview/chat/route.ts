import {NextResponse} from 'next/server';
import OpenAI from 'openai';
import {db} from '@/lib/db';
import {GUEST_PREVIEW_CHAT_LIMIT,previewReplyMode,reservePreviewReply} from '@/lib/owner-preview';
import {getPreview, previewReceptionistProfile} from '@/lib/preview-session';
import {boundedJson,rateLimit,requireSameOrigin,sourceKey,RequestError} from '@/lib/request-security';
import {verifiedFacts} from '@/lib/verified-facts';
import {websitePassages} from '@/lib/website-knowledge';
import {conversationEvidence,conversationGalleries,conversationFormat,parseConversationResponse,renderConversation,answerTrace,withProductSelection} from '@/lib/conversation-answer';
import {buildReceptionistInstructions,clinicConversationFormat,clinicDecision,clinicReferral,clinicRoutingInstructions,receptionistPolicyVersion} from '@/lib/receptionist-policy';
import {apiError,noStore} from '@/lib/api-errors';
import {messageForConversation} from '@/lib/chat-message';
import {storeMessageMedia} from '@/lib/product-media';
import {attachCatalogGalleries} from '@/lib/catalog-gallery-server';
import {productMediaIntegrity} from '@/lib/product-media-integrity';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){
 let lease:{id:string;turn:number;budgetReserved:boolean}|undefined;
 try{
  requireSameOrigin(req);const session=await getPreview(req,true),body=await boundedJson(req,8_000);
  if(!session.reviewed)throw new RequestError('Review and approve the extracted information first.',409,'REVIEW_REQUIRED');
  const message=typeof body.message==='string'?body.message.trim():'';
  if(!message||message.length>1600)throw new RequestError('Message must be 1–1600 characters.');
  if(!process.env.OPENAI_API_KEY)throw new RequestError('AI is not configured.',503);
  const mode=previewReplyMode(session),limit=mode==='guest'?GUEST_PREVIEW_CHAT_LIMIT:20;
  if(session.requests>=limit)throw new RequestError(`This preview has used its ${limit} messages. Start a new preview to continue.`,429,'PREVIEW_SESSION_LIMIT');
  const source=mode==='owner'?'owner:'+session.owner_user_id:sourceKey(req);
  await rateLimit('preview-chat:'+source,40,3600,{
   message:mode==='owner'?'This owner account has reached its hourly preview reply limit.':'This connection has reached its hourly preview reply limit.',
  });
  await rateLimit('preview-chat-global',Number(process.env.HALODESK_PREVIEW_CHAT_HOURLY_LIMIT)||200,3600,{
   message:'The site has reached its hourly preview reply allowance.',
  });
  const sql=db();const claimed=await sql`UPDATE preview_sessions SET busy_until=now()+interval '45 seconds',requests=requests+1
   WHERE id=${session.id} AND reviewed=true AND revision=${session.revision} AND requests=${session.requests} AND requests<${limit} AND expires_at>now()
    AND (busy_until IS NULL OR busy_until<now()) RETURNING id`;
  if(!claimed.length)throw new RequestError('This preview is already answering or has changed. Try again in a moment.',409,'PREVIEW_BUSY');
  lease={id:session.id,turn:session.requests+1,budgetReserved:false};
  await reservePreviewReply(mode);
  lease.budgetReserved=true;
  const facts=verifiedFacts(session.draft);
  const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,timeout:24000,maxRetries:0});
  const catalog=(session.draft.products??[]).map(productMediaIntegrity);
  const productCards=catalog.length>0;
  const websiteFacts=session.draft.websiteFacts;
  const history=session.messages.slice(-8).map(({role,content})=>({role,content:role==='assistant'?messageForConversation(content):content}));
  const passages=websitePassages(session.draft.websiteKnowledge??[],message,history.map(turn=>turn.content));
  const galleries=conversationGalleries(passages);
  const evidence=conversationEvidence(facts,passages,websiteFacts??[],catalog,{question:message,history},galleries);
  const profile=previewReceptionistProfile(session.draft);
  const clinic=profile==='clinic';
  const model=process.env.OPENAI_PREVIEW_MODEL||process.env.OPENAI_MODEL||'gpt-4.1-mini';
  const started=Date.now();
  const response=await client.responses.create({model,store:false,max_output_tokens:1600,
   instructions:buildReceptionistInstructions({profile,mode:'preview',productCards})+(clinic?'\n\n'+clinicRoutingInstructions:''),
   input:JSON.stringify({evidence,history,message}),text:{format:withProductSelection(clinic?clinicConversationFormat:conversationFormat,productCards)}});
  const parsed=parseConversationResponse(response);
  const decision=clinic?clinicDecision(parsed):null;
  const referral=decision?clinicReferral(decision):null;
  const answer:ReturnType<typeof renderConversation>=attachCatalogGalleries(
    referral??renderConversation(parsed,evidence,catalog,{galleries,question:message}),catalog,'/api/preview/photos');
  const {reply}=answer;
  const traceId=answerTrace('preview',model,evidence,{profile,policyVersion:receptionistPolicyVersion,clinicRoute:decision?.route,durationMs:Date.now()-started,usage:response.usage,replyCharacters:reply.length});
  const messages=[...session.messages,{role:'user',content:message},{role:'assistant',content:storeMessageMedia(reply,answer),shopping:null}].slice(-40);
  await sql`UPDATE preview_sessions SET messages=${JSON.stringify(messages)}::jsonb,busy_until=NULL WHERE id=${session.id} AND revision=${session.revision} AND requests=${lease.turn}`;lease=undefined;
  return NextResponse.json({...answer,trace_id:traceId,remaining:limit-1-session.requests},{headers:noStore});
 }catch(e){return apiError(e);}finally{
  if(lease){
   const sql=db();
   // A quota denial happens before the provider call and does not spend a preview message.
   await sql`UPDATE preview_sessions SET busy_until=NULL,requests=requests-${lease.budgetReserved?0:1}
    WHERE id=${lease.id} AND requests=${lease.turn}`.catch(()=>{});
  }
 }
}

export async function DELETE(req:Request){try{requireSameOrigin(req);const s=await getPreview(req);const sql=db();
 const rows=await sql`UPDATE preview_sessions SET messages='[]'::jsonb WHERE id=${s.id} AND (busy_until IS NULL OR busy_until<now()) RETURNING id`;
 if(!rows.length)throw new RequestError('Wait for the current reply before starting again.',409);
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
