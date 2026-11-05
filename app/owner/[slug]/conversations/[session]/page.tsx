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
 return <OwnerWorkspace business={access.business} ownerName={owner.display_name} section="inbox" title="Conversation" description="Review the transcript, take over as staff, or request an AI summary.">
  <p><Link href={`/owner/${slug}/conversations`} className="table-link">← All conversations</Link></p>
  <ConversationManager slug={slug} session={session}/>
 </OwnerWorkspace>;
}
