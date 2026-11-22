import {NextResponse} from 'next/server';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {db} from '@/lib/db';
import {boundedJson,rateLimit,RequestError} from '@/lib/request-security';
import {summarizeConversation} from '@/lib/conversation-summary';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 if(!sameOrigin(req))throw new RequestError('Invalid origin.',403);
 const body=await boundedJson(req,8_000),access=await ownerBusiness(String(body.slug||''));
 if(!access)throw new RequestError('Not authorized.',403);
 const session=String(body.session_id||'');if(!/^[0-9a-f-]{36}$/i.test(session))throw new RequestError('Invalid conversation.');
 const sql=db();const messages=await sql`SELECT id,role,content FROM (SELECT id,role,content FROM messages WHERE business_id=${access.business.id} AND session_id=${session} ORDER BY id DESC LIMIT 50) m ORDER BY id ASC`;
 if(!messages.length)throw new RequestError('Conversation not found.',404);
 const through=String(messages.at(-1)!.id);
 const cached=await sql`SELECT summary FROM conversation_summaries WHERE business_id=${access.business.id} AND session_id=${session} AND through_message_id=${through}`;
 if(cached.length)return NextResponse.json({summary:cached[0].summary,cached:true},{headers:noStore});
 await rateLimit('summary:'+access.business.id,20);
 const summary=await summarizeConversation(messages as any,access.business.id);
 await sql`INSERT INTO conversation_summaries(business_id,session_id,through_message_id,summary) VALUES(${access.business.id},${session},${through},${JSON.stringify(summary)}::jsonb)
  ON CONFLICT(business_id,session_id) DO UPDATE SET through_message_id=EXCLUDED.through_message_id,summary=EXCLUDED.summary,created_at=now()
  WHERE conversation_summaries.through_message_id<=EXCLUDED.through_message_id`;
 return NextResponse.json({summary,through_message_id:through},{headers:noStore});
}catch(e){return apiError(e);}}
