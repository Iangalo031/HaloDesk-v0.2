import {redirect,notFound} from 'next/navigation';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import StockAlertsManager from '@/components/StockAlertsManager';
export const dynamic='force-dynamic';
export default async function StockAlertsPage({params}:{params:Promise<{slug:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const {slug}=await params,a=await ownerBusiness(slug);if(!a)notFound();
 return <OwnerWorkspace business={a.business} ownerName={owner.display_name} section="alerts" title="Availability alerts" description="Help interested customers know when an item becomes available."><StockAlertsManager slug={slug}/></OwnerWorkspace>;
}
