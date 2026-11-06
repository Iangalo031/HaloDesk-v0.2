import {NextResponse} from 'next/server';
import OpenAI from 'openai';
import {db} from '@/lib/db';
import {GUEST_PREVIEW_CHAT_LIMIT,previewReplyMode,reservePreviewReply} from '@/lib/owner-preview';
import {getPreview} from '@/lib/preview-session';
import {boundedJson,rateLimit,requireSameOrigin,sourceKey,RequestError} from '@/lib/request-security';
import {verifiedFacts} from '@/lib/verified-facts';
import {previewReplyFormat,previewReplyInstructions,previewBusinessInstructions,previewShoppingInstructions,renderPreviewReply,type PreviewChoice} from '@/lib/preview-reply';
import {planShopping,shoppingReply} from '@/lib/preview-shopping';
import {websiteBusinessReply} from '@/lib/preview-business';
import {renderWebsiteAnswers,websiteAnswerInstructions,websitePassages} from '@/lib/website-knowledge';
import {businessReceptionistGuidance} from '@/lib/receptionist-style';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){
 let lease:{id:string;turn:number}|undefined;
 try{
  requireSameOrigin(req);const session=await getPreview(req),body=await boundedJson(req,8_000);
  if(!session.reviewed)throw new RequestError('Review and approve the extracted information first.',409,'REVIEW_REQUIRED');
  const message=typeof body.message==='string'?body.message.trim():'';
  if(!message||message.length>1600)throw new RequestError('Message must be 1–1600 characters.');
  if(!process.env.OPENAI_API_KEY)throw new RequestError('AI is not configured.',503);
  const mode=previewReplyMode(session),limit=mode==='guest'?GUEST_PREVIEW_CHAT_LIMIT:20;
  await rateLimit('preview-chat:'+sourceKey(req),40);await rateLimit('preview-chat-global',Number(process.env.HALODESK_PREVIEW_CHAT_HOURLY_LIMIT)||200);
  const sql=db();const claimed=await sql`UPDATE preview_sessions SET busy_until=now()+interval '45 seconds',requests=requests+1
   WHERE id=${session.id} AND reviewed=true AND revision=${session.revision} AND requests=${session.requests} AND requests<${limit} AND expires_at>now()
    AND (busy_until IS NULL OR busy_until<now()) RETURNING id`;
  if(!claimed.length)throw new RequestError(`Preview is busy or its ${limit}-message limit has been reached.`,429);
  lease={id:session.id,turn:session.requests+1};
  await reservePreviewReply(mode);
  const facts=verifiedFacts(session.draft);
  const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,timeout:24000,maxRetries:0});
  const catalog=session.draft.products??[];
  const websiteFacts=session.draft.websiteFacts;
  const history=session.messages.slice(-8).map(({role,content})=>({role,content}));
  const passages=websitePassages(session.draft.websiteKnowledge??[],message,history.filter(turn=>turn.role==='user').map(turn=>turn.content));
  const source=session.draft.products?session.sources[0]:null;
  const last=session.messages.at(-1);
  const shoppingContext=last?.role==='assistant'?last.shopping??null:null;
  const instructions=[previewReplyInstructions,businessReceptionistGuidance(catalog.length?'Retail':[session.draft.business.name,session.draft.business.description].filter(Boolean).join(' ')),catalog.length?previewShoppingInstructions:'Set shopping=null.',websiteFacts?previewBusinessInstructions:'Set website_topics to an empty array.',passages.length?websiteAnswerInstructions:'Set website_answers to an empty array.'].join('\n');
  const response=await client.responses.create({
   model:process.env.OPENAI_PREVIEW_MODEL||process.env.OPENAI_MODEL||'gpt-4.1-mini',
   store:false,max_output_tokens:passages.length?1050:640,instructions,
   input:JSON.stringify({facts,products:catalog.map(({name,category,description},id)=>({id,name,category,description})),shopping_context:shoppingContext,website_profile:websiteFacts??[],website_sources:passages,history,message}),
   text:{format:previewReplyFormat},
  });
  if(response.status!=='completed'||!response.output_text)throw new RequestError('AI could not complete this reply. Please try again.',503);
  const choice=JSON.parse(response.output_text) as PreviewChoice;
  const shopping=catalog.length&&['facts','clarify','off_topic'].includes(String(choice.intent))
   ? planShopping(message,choice.shopping,choice.product_ids,catalog,shoppingContext) : null;
  const filipino=choice.language==='fil'||/\b(?:sino|ilan|paano|pano|makocontact|makatawag|kayong|nyo|niyo|gano|gaano)\b/i.test(message);
  const offerContact=choice.intent==='booking'||choice.intent==='human';
  const profile=websiteFacts&&choice.intent!=='urgent_care'
   ? websiteBusinessReply(message,choice.website_topics,websiteFacts,session.sources,filipino,offerContact) : null;
  const actionOnly=offerContact||choice.intent==='urgent_care';
  const selectedFacts=Array.isArray(choice.fact_ids)?choice.fact_ids:[];
  const hasStructuredAnswer=choice.intent==='facts'&&facts.some(fact=>selectedFacts.includes(fact.id));
  const websiteAnswer=shopping||actionOnly?null:renderWebsiteAnswers(choice.website_answers,passages,message,filipino,
   topic=>topic?profile?.covers(topic)===true:!!profile||hasStructuredAnswer);
  const regularChoice={...choice,language:filipino?'fil':choice.language};
  if((profile||websiteAnswer)&&hasStructuredAnswer){
   regularChoice.needs_staff=false;
   if(profile)regularChoice.localized_text='';
  }
  const regular=shopping
   ? shoppingReply(shopping.action,shopping.context,catalog,source,filipino)
   : renderPreviewReply(facts,catalog,source,regularChoice,session.draft.business.name);
  const answers=[profile,websiteAnswer].filter(answer=>answer!==null);
  if(actionOnly)answers.unshift(regular);
  else if(!answers.length||shopping||hasStructuredAnswer)answers.push(regular);
  const reply=answers.map(answer=>answer.reply).filter(Boolean).join('\n\n');
  const links=[...new Map(answers.flatMap(answer=>answer.links).map(link=>[link.url,link])).values()].slice(0,4);
  const messages=[...session.messages,{role:'user',content:message},{role:'assistant',content:reply,shopping:shopping?.context??null}].slice(-40);
  await sql`UPDATE preview_sessions SET messages=${JSON.stringify(messages)}::jsonb,busy_until=NULL WHERE id=${session.id} AND revision=${session.revision} AND requests=${lease.turn}`;lease=undefined;
  return NextResponse.json({reply,links,remaining:limit-1-session.requests},{headers:noStore});
 }catch(e){return apiError(e);}finally{if(lease){const sql=db();await sql`UPDATE preview_sessions SET busy_until=NULL WHERE id=${lease.id} AND requests=${lease.turn}`.catch(()=>{});}}
}

export async function DELETE(req:Request){try{requireSameOrigin(req);const s=await getPreview(req);const sql=db();
 const rows=await sql`UPDATE preview_sessions SET messages='[]'::jsonb WHERE id=${s.id} AND (busy_until IS NULL OR busy_until<now()) RETURNING id`;
 if(!rows.length)throw new RequestError('Wait for the current reply before starting again.',409);
 return NextResponse.json({ok:true},{headers:noStore});
}catch(e){return apiError(e);}}
