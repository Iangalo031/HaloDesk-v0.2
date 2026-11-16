import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import { db } from '@/lib/db';
import ConversationManager from '@/components/ConversationManager';
import OwnerWorkspace from '@/components/OwnerWorkspace';
export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function OwnerConversation({params}:{params:Promise<{slug:string;session:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug,session}=await params,access=await ownerBusiness(slug);if(!access||!uuid.test(session))notFound();
 const sql=db();const exists=await sql`SELECT 1 FROM messages WHERE business_id=${access.business.id} AND session_id=${session} LIMIT 1`;if(!exists.length)notFound();
 const [live] = await sql`SELECT id, status FROM live_chat_requests
   WHERE business_id = ${access.business.id} AND session_id = ${session} AND status IN ('waiting', 'offered', 'active')`;
 const [staff] = await sql`SELECT
   EXISTS (SELECT 1 FROM chat_controls WHERE business_id = ${access.business.id} AND session_id = ${session} AND mode = 'human')
   OR EXISTS (SELECT 1 FROM channel_conversations WHERE business_id = ${access.business.id} AND session_id = ${session}) AS manual`;
 return <OwnerWorkspace business={access.business} ownerName={owner.display_name} section="inbox" title="Conversation" description="Review the transcript, summarize the conversation, or save a follow-up.">
  <p><Link href={`/owner/${slug}/conversations`} className="table-link">← All conversations</Link></p>
  {live && <p><Link className="table-link" href={`/owner/${slug}/live-chat?ticket=${live.id}`}>Open request in Live Chat →</Link></p>}
  <ConversationManager slug={slug} session={session} allowStaffReply={!live && staff.manual===true}/>
 </OwnerWorkspace>;
}
