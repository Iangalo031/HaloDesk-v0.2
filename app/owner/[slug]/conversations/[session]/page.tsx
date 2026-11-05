import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import { db } from '@/lib/db';
import ConversationManager from '@/components/ConversationManager';
export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function OwnerConversation({params}:{params:Promise<{slug:string;session:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug,session}=await params,access=await ownerBusiness(slug);if(!access||!uuid.test(session))notFound();
 const sql=db();const exists=await sql`SELECT 1 FROM messages WHERE business_id=${access.business.id} AND session_id=${session} LIMIT 1`;if(!exists.length)notFound();
 return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/owner">✳ HaloDesk</Link><Link href={`/owner/${slug}/conversations`} className="table-link">← All conversations</Link></nav><header className="setting-title"><div className="eyebrow">OWNER INBOX</div><h1>{access.business.name}</h1><p>Human takeover lets you reply directly, then return the conversation to the AI.</p></header><ConversationManager slug={slug} session={session}/></div></main>;
}
