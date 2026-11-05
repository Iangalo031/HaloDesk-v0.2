import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import { getServices } from '@/lib/db';
import BookingCalendar from '@/components/BookingCalendar';
export const dynamic='force-dynamic';
export default async function OwnerBookings({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();
  const b=access.business,services=await getServices(b.id);
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/owner">✳ HaloDesk</Link><Link className="table-link" href={`/owner/${slug}`}>← Business settings</Link></nav>
    <div className="setting-title"><div className="eyebrow">MY BUSINESS BOOKINGS</div><h1>{b.name} appointments</h1><p>Manage customer appointments. Only authorized owners can view this calendar.</p></div><BookingCalendar slug={slug} timezone={b.timezone} services={services.map(s=>({name:s.name}))}/>
  </div></main>;
}
