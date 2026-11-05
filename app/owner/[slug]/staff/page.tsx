import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { getOwner,ownerBusiness } from '@/lib/owner-auth';
import StaffManager from '@/components/StaffManager';
export const dynamic='force-dynamic';
export default async function StaffPage({params}:{params:Promise<{slug:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,access=await ownerBusiness(slug);if(!access)notFound();const b=access.business;
 return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/owner">✳ HaloDesk</Link><Link className="table-link" href={`/owner/${slug}`}>← Business settings</Link></nav><header className="setting-title"><div className="eyebrow">STAFF MANAGEMENT</div><h1>{b.name}</h1><p>Weekly working hours for staff. Staff-specific booking availability is checked in real time.</p></header><StaffManager slug={slug} openDays={b.open_days} open={String(b.open_time).slice(0,5)} close={String(b.close_time).slice(0,5)}/></div></main>;
}
