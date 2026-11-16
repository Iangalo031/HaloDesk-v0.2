import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerLiveInbox from '@/components/OwnerLiveInbox';
import OwnerWorkspace from '@/components/OwnerWorkspace';
export const dynamic='force-dynamic';
export default async function OwnerConversations({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{view?:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();
 const manual = (await searchParams).view === 'manual';
 return <OwnerWorkspace business={access.business} ownerName={owner.display_name} section="inbox" title={manual ? "Manual and channel chats" : "AI Chats"}
    description={manual ? "Continue previous staff conversations or reply on connected channels." : "Review conversations handled by the AI receptionist."}>
  <p><Link className="table-link" href={`/owner/${slug}/conversations${manual ? '' : '?view=manual'}`}>
    {manual ? '← AI Chats' : 'Manual and channel chats →'}
  </Link></p>
  <OwnerLiveInbox key={manual ? 'manual' : 'ai'} slug={slug} view={manual ? 'manual' : 'ai'}/>
 </OwnerWorkspace>;
}
