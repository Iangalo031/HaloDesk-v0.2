import {notFound,redirect} from 'next/navigation';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import OwnerChannels from '@/components/OwnerChannels';
export const dynamic='force-dynamic';
export default async function Channels({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{authorized?:string;error?:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();const query=await searchParams;
 return <OwnerWorkspace business={access.business} ownerName={owner.display_name} section="channels" title="Channels" description="Connect your business accounts and manage where your AI receptionist replies."><OwnerChannels slug={slug} authorized={query.authorized} error={query.error}/></OwnerWorkspace>;
}
