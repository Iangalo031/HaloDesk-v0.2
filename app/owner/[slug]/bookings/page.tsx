import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import { getServices } from '@/lib/db';
import BookingCalendar from '@/components/BookingCalendar';
import OwnerWorkspace from '@/components/OwnerWorkspace';
export const dynamic='force-dynamic';
export default async function OwnerBookings({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();
  const b=access.business,services=await getServices(b.id);
  return <OwnerWorkspace business={b} ownerName={owner.display_name} section="calendar" title="Calendar" description="View and manage confirmed customer appointments in your business time zone.">
    <BookingCalendar slug={slug} timezone={b.timezone} services={services.map(s=>({name:s.name}))}/>
  </OwnerWorkspace>;
}
