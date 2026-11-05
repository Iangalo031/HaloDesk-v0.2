import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import BusinessSettings from '@/components/BusinessSettings';
import OwnerNotificationSettings from '@/components/OwnerNotificationSettings';

export const dynamic='force-dynamic';

export default async function OwnerWorkspaceSettings({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const b=access.business,sql=db();
  const services=await sql`SELECT id,name,description,duration_minutes,price,currency,active FROM services WHERE business_id=${b.id} ORDER BY name`;

  return <OwnerWorkspace business={b} ownerName={owner.display_name} section="settings" title="Settings" description="Manage your receptionist instructions, services, staff, and notifications.">
    <BusinessSettings apiBase="/api/owner" key={b.slug} initial={{slug:b.slug,name:b.name,category:b.category,description:b.description,instructions:b.instructions,timezone:b.timezone,open_time:String(b.open_time).slice(0,5),close_time:String(b.close_time).slice(0,5),open_days:b.open_days}} initialServices={services.map(s=>({id:s.id,name:s.name,description:s.description,duration_minutes:Number(s.duration_minutes),price:String(s.price),currency:String(s.currency),active:s.active}))}/>
    <div className="v4-two-panels">
      <OwnerNotificationSettings slug={slug}/>
      <section className="settings-card"><h2>Staff and access</h2><p>Manage staff schedules and open your owner account settings.</p><p><Link className="table-link" href={`/owner/${slug}/staff`}>Manage staff ↗</Link></p><p><Link className="table-link" href="/owner">My businesses and owner account ↗</Link></p></section>
    </div>
  </OwnerWorkspace>;
}
