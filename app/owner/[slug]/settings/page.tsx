import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import WorkspaceSettings from '@/components/WorkspaceSettings';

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

  return <OwnerWorkspace business={b} ownerName={owner.display_name} section="settings" title="Settings" description="Choose what you want to update.">
    <WorkspaceSettings key={b.slug+':'+(b.brain_revision??0)}
      initial={{slug:b.slug,revision:b.brain_revision??0,name:b.name,category:b.category,description:b.description,
        instructions:b.instructions,timezone:b.timezone,open_time:String(b.open_time).slice(0,5),close_time:String(b.close_time).slice(0,5),open_days:b.open_days}}
      services={services.map(s=>({id:s.id,name:s.name,description:s.description,duration_minutes:Number(s.duration_minutes),
        price:String(s.price),currency:String(s.currency),active:s.active}))}/>
  </OwnerWorkspace>;
}
