import {notFound,redirect} from 'next/navigation';
import {db} from '@/lib/db';
import {readBookingCalendar} from '@/lib/booking';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import {readPublishedBookingDrafts} from '@/lib/business-sync';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import WorkspaceSettings from '@/components/WorkspaceSettings';

export const dynamic='force-dynamic';

export default async function OwnerWorkspaceSettings({params,searchParams}:{
  params:Promise<{slug:string}>;searchParams:Promise<{service?:string|string[]}>;
}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const b=access.business,sql=db();
  const [services,booking,query,calendar]=await Promise.all([
    sql`SELECT s.id,s.name,s.description,s.duration_minutes,s.price,s.currency,s.active,to_jsonb(s)->>'price_note' AS price_note
      FROM services s WHERE s.business_id=${b.id} ORDER BY s.name`,
    readPublishedBookingDrafts(b.id),
    searchParams,
    readBookingCalendar(b.id,true),
  ]);

  return <OwnerWorkspace business={b} ownerName={owner.display_name} section="settings" title="Settings" description="Choose what you want to update.">
    <WorkspaceSettings key={b.slug+':'+(b.brain_revision??0)}
      initial={{slug:b.slug,revision:b.brain_revision??0,name:b.name,category:b.category,description:b.description,
        instructions:b.instructions,timezone:b.timezone,open_time:String(b.open_time).slice(0,5),close_time:String(b.close_time).slice(0,5),open_days:b.open_days}}
      websiteServices={booking?.suggestions??[]} preferredService={typeof query.service==='string'?query.service:undefined} bookingCalendar={calendar}
      services={services.map(s=>({id:s.id,name:s.name,description:s.description,duration_minutes:Number(s.duration_minutes),
        price:s.price===null?'':String(s.price),currency:s.currency??'',pricing:s.price===null?'quote':'fixed',price_note:s.price_note??'',active:s.active}))}/>
  </OwnerWorkspace>;
}
