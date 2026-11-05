import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import StaffManager from '@/components/StaffManager';
import OwnerWorkspace from '@/components/OwnerWorkspace';
export const dynamic='force-dynamic';
export default async function StaffPage({params}:{params:Promise<{slug:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();const b=access.business;
 return <OwnerWorkspace business={b} ownerName={owner.display_name} section="settings" title="Staff" description="Set the weekly working hours used to check appointment availability.">
  <p><Link href={`/owner/${slug}/settings`} className="table-link">← Settings</Link></p>
  <StaffManager slug={slug} openDays={b.open_days} open={String(b.open_time).slice(0,5)} close={String(b.close_time).slice(0,5)}/>
 </OwnerWorkspace>;
}
