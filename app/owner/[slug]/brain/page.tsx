import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import {businessSyncEnabled} from '@/lib/business-sync';
import {readBrainSummary} from '@/lib/business-brain';
import BusinessBrainHub from '@/components/BusinessBrainHub';
import type {InformationalService} from '@/components/WorkspaceBrainActions';

export const dynamic='force-dynamic';

export default async function OwnerBusinessBrain({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const business=access.business,sql=db();
  const [informational,summary]=await Promise.all([
    sql`SELECT id,name,description,price_mode,price_text,duration_mode,duration_text
      FROM service_import_notes WHERE business_id=${business.id} ORDER BY name LIMIT 100`,
    readBrainSummary(business.id,owner.id),
  ]);

  return <OwnerWorkspace business={business} ownerName={owner.display_name} section="brain" title="Business Brain" description="Your business information, in one place. Review what your AI knows and fill in the gaps.">
    <BusinessBrainHub key={slug+':'+(business.brain_revision??0)} revision={business.brain_revision??0} slug={slug} timezone={business.timezone}
      summary={summary} informational={informational as InformationalService[]} syncEnabled={businessSyncEnabled()}/>
  </OwnerWorkspace>;
}
