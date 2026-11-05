import {notFound,redirect} from 'next/navigation';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerLiveInbox from '@/components/OwnerLiveInbox';
import OwnerWorkspace from '@/components/OwnerWorkspace';
export const dynamic='force-dynamic';
export default async function OwnerConversations({params}:{params:Promise<{slug:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();
 return <OwnerWorkspace business={access.business} ownerName={owner.display_name} section="inbox" title="Inbox" description="See incoming messages, reply directly, and hand a conversation back to your AI receptionist.">
  <OwnerLiveInbox slug={slug}/>
 </OwnerWorkspace>;
}
