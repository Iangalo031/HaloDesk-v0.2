import {boundedJson,RequestError} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { ownerBusiness,sameOrigin } from '@/lib/owner-auth';
import { db } from '@/lib/db';
import { notifyOwners } from '@/lib/owner-notifications';
import {learnFromNewStaffReply} from '@/lib/learning';
import {messageWithMedia} from '@/lib/product-media';
import {queueChannelStaffReply} from '@/lib/channel-worker';
import {conversationRevision} from '@/lib/conversation-revision';
export const runtime='nodejs';export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
  const url=new URL(req.url),access=await ownerBusiness(url.searchParams.get('slug')||''),session=url.searchParams.get('session_id')||'';
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  if(!uuid.test(session))return NextResponse.json({error:'Invalid session.'},{status:400});
  const sql=db(),snapshot=await conversationRevision(access.business.id,session);
  if(!snapshot.message_count)return NextResponse.json({error:'Session not found.'},{status:404});
  const channel=await sql`SELECT c.provider,c.display_name FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id WHERE v.business_id=${access.business.id} AND v.session_id=${session}`;
  const meta={mode:snapshot.mode,revision:snapshot.revision,channel:channel[0]??null};
  if(url.searchParams.get('revision')===snapshot.revision)return NextResponse.json({...meta,unchanged:true},{headers:{'Cache-Control':'no-store'}});
  const rows=await sql`SELECT m.role,m.content,m.id,o.status AS delivery_status,o.error AS delivery_error,o.media_status
    FROM (SELECT role,content,id FROM messages WHERE business_id=${access.business.id} AND session_id=${session} ORDER BY id DESC LIMIT 100) m
    LEFT JOIN channel_outgoing o ON o.message_id=m.id AND o.business_id=${access.business.id} ORDER BY m.id ASC`;
  return NextResponse.json({...meta,messages:rows.map(row=>messageWithMedia({id:row.id,role:row.role,content:row.content,delivery_status:row.delivery_status,delivery_error:row.delivery_error,media_status:row.media_status}))},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
    const session=String(body.session_id||''),action=String(body.action||'');
    if(!uuid.test(session)||!['takeover','release','reply'].includes(action))return NextResponse.json({error:'Invalid action.'},{status:400});
    const sql=db();const exists=await sql`SELECT 1 FROM messages WHERE business_id=${access.business.id} AND session_id=${session} LIMIT 1`;
    if(!exists.length)return NextResponse.json({error:'Session not found.'},{status:404});
    const [managed] = await sql`SELECT id FROM live_chat_requests
      WHERE business_id = ${access.business.id} AND session_id = ${session}
        AND status IN ('waiting', 'offered', 'active')`;
    if (managed) throw new RequestError('Open Live Chat to manage this customer request.', 409, 'MANAGED_LIVE_CHAT');
    if(action==='reply'){
      const content=typeof body.content==='string'?body.content.trim():'';
      if(!content||content.length>1600)return NextResponse.json({error:'Message must be 1-1600 characters.'},{status:400});
      if(await queueChannelStaffReply(access.business.id,session,content))return NextResponse.json({ok:true,mode:'human',delivery:'queued'});
      await sql`INSERT INTO chat_controls(business_id,session_id,mode) VALUES(${access.business.id},${session},'human') ON CONFLICT(business_id,session_id) DO UPDATE SET mode='human',updated_at=now()`;
      const inserted=await sql`INSERT INTO messages(business_id,session_id,role,content) VALUES(${access.business.id},${session},'staff',${content}) RETURNING id`;
      // Nonfatal: chat delivery succeeds even if learning AI is unavailable.
      try{await learnFromNewStaffReply(access.business,session,inserted[0].id,content);}catch(error){console.error('Optional learning extraction failed',error);}
    }else{
      const mode=action==='takeover'?'human':'ai';
      await sql`INSERT INTO chat_controls(business_id,session_id,mode) VALUES(${access.business.id},${session},${mode}) ON CONFLICT(business_id,session_id) DO UPDATE SET mode=EXCLUDED.mode,updated_at=now()`;
      if(action==='takeover')try{await notifyOwners(access.business,'human_takeover',`${access.owner.display_name} took over an active customer chat. Open the Live Inbox to respond.`,{sessionId:session});}catch(e){console.error('Takeover owner alert failed',e);}
    }
    return NextResponse.json({ok:true,mode:action==='release'?'ai':'human'});
  }catch(e){if(e instanceof RequestError)return NextResponse.json({error:e.message},{status:e.status});console.error('Conversation action failed',e);return NextResponse.json({error:'Unable to update thread.'},{status:503});}
}
