import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import SmartImport from '@/components/SmartImport';
import BusinessFaqs from '@/components/BusinessFaqs';
import LearningCenter from '@/components/LearningCenter';

export const dynamic='force-dynamic';

export default async function OwnerBusinessBrain({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const business=access.business,sql=db();
  const informational=await sql`SELECT id,name,price_mode,price_text,duration_mode,duration_text
    FROM service_import_notes WHERE business_id=${business.id} ORDER BY name LIMIT 100`;

  return <OwnerWorkspace business={business} ownerName={owner.display_name} section="brain" title="Business Brain" description="Import and review business information, then teach your receptionist what to say.">
    <SmartImport slug={slug}/>
    <BusinessFaqs slug={slug}/>
    <LearningCenter slug={slug}/>
    <section className="settings-card"><h2>Informational services</h2><p>The receptionist can answer questions about these listings. Booking requires a confirmed price and duration.</p>
      {informational.length?<ul>{informational.map(service=><li key={service.id}><strong>{service.name}</strong> — {service.price_text||service.price_mode}; {service.duration_text||service.duration_mode}</li>)}</ul>:<p>No informational services yet.</p>}
    </section>
  </OwnerWorkspace>;
}
