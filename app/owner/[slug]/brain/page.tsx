import Link from 'next/link';
import styles from '@/components/business-brain.module.css';
import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import SmartImport from '@/components/SmartImport';
import BusinessFaqs from '@/components/BusinessFaqs';
import LearningCenter from '@/components/LearningCenter';
import BusinessDataSync from '@/components/BusinessDataSync';
import {businessSyncEnabled} from '@/lib/business-sync';

export const dynamic='force-dynamic';

export default async function OwnerBusinessBrain({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const business=access.business,sql=db();
  const [informational,counts]=await Promise.all([
    sql`SELECT id,name,price_mode,price_text,duration_mode,duration_text
      FROM service_import_notes WHERE business_id=${business.id} ORDER BY name LIMIT 100`,
    sql`SELECT
      (SELECT count(*)::int FROM services WHERE business_id=${business.id} AND active=true) AS services,
      (SELECT count(*)::int FROM business_faqs WHERE business_id=${business.id}) AS faqs`,
  ]);

  return <OwnerWorkspace business={business} ownerName={owner.display_name} section="brain" title="Business Brain" description="Add business information and review what your AI receptionist can use.">
    <div className={styles.brain}>
      <SmartImport slug={slug}/>
      {businessSyncEnabled()&&<BusinessDataSync slug={slug} timezone={business.timezone}/>}
      <section className={styles.status} aria-label="Published knowledge">
        <div><h2>Knowledge status</h2><p className={styles.muted}>{counts[0]?.services??0} active services · {counts[0]?.faqs??0} published FAQs</p></div>
        <Link href={`/owner/${slug}/settings#receptionist-instructions`}>AI instructions ↗</Link>
      </section>
      <details className={styles.disclosure}>
        <summary>Business knowledge</summary>
        <div className={styles.disclosureBody}>
          <BusinessFaqs slug={slug}/>
          <section className="settings-card"><h2>Informational services</h2><p>The receptionist can explain these listings. Booking requires an approved price and duration.</p>
            {informational.length?<ul>{informational.map(service=><li key={service.id}><strong>{service.name}</strong> — {service.price_text||'Price: '+service.price_mode.replaceAll('_',' ')}; {service.duration_text||'Duration: '+service.duration_mode.replaceAll('_',' ')}</li>)}</ul>:<p>No informational services yet.</p>}
          </section>
        </div>
      </details>
      <details className={styles.disclosure}>
        <summary>Learning suggestions and activity</summary>
        <div className={styles.disclosureBody}><LearningCenter slug={slug}/></div>
      </details>
    </div>
  </OwnerWorkspace>;
}
