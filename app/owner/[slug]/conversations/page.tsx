import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerLiveInbox from '@/components/OwnerLiveInbox';
export const dynamic='force-dynamic';
export default async function OwnerConversations({params}:{params:Promise<{slug:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();
 return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/owner">✳ HaloDesk</Link><Link className="table-link" href={`/owner/${slug}`}>← Business dashboard</Link></nav><header className="setting-title"><div className="eyebrow">LIVE CUSTOMER CONVERSATIONS</div><h1>{access.business.name} inbox</h1><p>See incoming messages, reply directly, and hand a conversation back to your AI receptionist.</p></header><OwnerLiveInbox slug={slug}/></div></main>;
}
