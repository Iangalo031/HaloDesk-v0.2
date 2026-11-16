import {boundedJson} from '@/lib/request-security';
import {NextResponse} from 'next/server';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {db} from '@/lib/db';
import {messagePlainText} from '@/lib/chat-message';
export const runtime='nodejs';export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
 const url=new URL(req.url),view=url.searchParams.get('view'),access=await ownerBusiness(url.searchParams.get('slug')||'');
 if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
 try{
  const sql=db();const rows=await sql`SELECT latest.session_id,latest.id AS last_id,latest.role AS last_role,
    left(split_part(latest.content,E'\n\nHaloDesk product cards v1 · ',1),240) AS preview,
    latest.created_at AS latest_at,(SELECT c.provider FROM channel_conversations v JOIN business_channels c ON c.id=v.channel_id WHERE v.business_id=${access.business.id} AND v.session_id=latest.session_id) AS channel,COALESCE(ctrl.mode,'ai') AS mode,COALESCE(seen.last_seen_id,0) AS last_seen_id,
    COALESCE((SELECT count(*)::int FROM messages unread WHERE unread.business_id=${access.business.id}
      AND unread.session_id=latest.session_id AND unread.role='user' AND unread.id>COALESCE(seen.last_seen_id,0)),0)::int AS unread_count,
    (SELECT max(m2.created_at) FROM messages m2 WHERE m2.business_id=${access.business.id} AND m2.session_id=latest.session_id AND m2.role='user') AS last_customer_at
    FROM (SELECT DISTINCT ON(session_id) session_id,id,role,content,created_at FROM messages WHERE business_id=${access.business.id} ORDER BY session_id,id DESC) latest
    LEFT JOIN chat_controls ctrl ON ctrl.business_id=${access.business.id} AND ctrl.session_id=latest.session_id
    LEFT JOIN owner_conversation_reads seen ON seen.business_id=${access.business.id} AND seen.session_id=latest.session_id AND seen.owner_user_id=${access.owner.id}
    WHERE (${view === 'ai'} = false OR COALESCE(ctrl.mode,'ai') = 'ai')
      AND (${view === 'manual'} = false OR (
        (ctrl.mode = 'human' OR EXISTS (SELECT 1 FROM channel_conversations cc
          WHERE cc.business_id = ${access.business.id} AND cc.session_id = latest.session_id))
        AND NOT EXISTS (SELECT 1 FROM live_chat_requests r WHERE r.business_id = ${access.business.id}
          AND r.session_id = latest.session_id AND r.status IN ('waiting', 'offered', 'active'))
      ))
    ORDER BY latest.id DESC LIMIT 80`;
  return NextResponse.json({sessions:rows.map(row=>({...row,preview:row.last_role==='assistant'?messagePlainText(String(row.preview)):row.preview}))},{headers:{'Cache-Control':'no-store'}});
 }catch(e){console.error('Owner live inbox failed',e);return NextResponse.json({error:'Could not load live inbox.'},{status:503});}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
 try{
  const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||'')),session=String(body.session_id||'');
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  if(!uuid.test(session))return NextResponse.json({error:'Invalid conversation.'},{status:400});
  const sql=db();const max=await sql`SELECT max(id) AS last_id FROM messages WHERE business_id=${access.business.id} AND session_id=${session}`;
  if(max[0]?.last_id===null)return NextResponse.json({error:'Conversation not found.'},{status:404});
  await sql`INSERT INTO owner_conversation_reads(owner_user_id,business_id,session_id,last_seen_id)
    VALUES(${access.owner.id},${access.business.id},${session},${max[0].last_id})
    ON CONFLICT(owner_user_id,business_id,session_id) DO UPDATE SET last_seen_id=GREATEST(owner_conversation_reads.last_seen_id,EXCLUDED.last_seen_id),seen_at=now()`;
  return NextResponse.json({ok:true});
 }catch(e){console.error('Inbox mark read failed',e);return NextResponse.json({error:'Unable to mark conversation read.'},{status:503});}
}
