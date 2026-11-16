import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import BusinessSettings from '@/components/BusinessSettings';
import AdminOwnerManager from '@/components/AdminOwnerManager';
import AdminPlanSettings from '@/components/AdminPlanSettings';
import ModelSettings from '@/components/ModelSettings';
export const dynamic='force-dynamic';
export default async function BusinessDashboard({params}:{params:Promise<{slug:string}>}){
  if(!await isAdmin())redirect('/login');const {slug}=await params;
  const sql=db();const b=await sql`SELECT * FROM businesses WHERE slug=${slug} LIMIT 1`;
  if(!b.length)notFound();const business=b[0];
  const services=await sql`SELECT s.id,s.name,s.description,s.duration_minutes,s.price,s.currency,s.active,to_jsonb(s)->>'price_note' AS price_note
    FROM services s WHERE s.business_id=${business.id} ORDER BY s.name`;
  const owners=await sql`SELECT u.id,u.email,u.display_name,u.force_password_change,u.active FROM owner_users u JOIN business_memberships m ON m.owner_user_id=u.id WHERE m.business_id=${business.id} AND m.active=true ORDER BY u.email`;
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/dashboard"><span className="brand-mark">✳</span> HaloDesk</Link><Link href="/dashboard" className="table-link">← All businesses</Link></nav>
    <header className="setting-title"><div className="eyebrow">BUSINESS SETTINGS</div><h1>{business.name}</h1><p><code>/b/{business.slug}</code> · <Link href={`/b/${business.slug}`} target="_blank" className="table-link">Preview chatbot ↗</Link></p></header>
    <BusinessSettings key={business.slug} initial={{slug:business.slug,name:business.name,category:business.category,description:business.description,instructions:business.instructions,timezone:business.timezone,open_time:String(business.open_time).slice(0,5),close_time:String(business.close_time).slice(0,5),open_days:business.open_days}} initialServices={services.map(s=>({id:s.id,name:s.name,description:s.description,duration_minutes:Number(s.duration_minutes),price:s.price===null?'':String(s.price),currency:s.currency??'',pricing:s.price===null?'quote':'fixed',price_note:s.price_note??'',active:s.active}))}/>
    <AdminPlanSettings slug={business.slug}/>
    <ModelSettings slug={business.slug} initial={String(business.ai_tier||'default')}/>
    <AdminOwnerManager slug={business.slug} initialOwners={owners as {id:string;email:string;display_name:string;force_password_change:boolean;active:boolean}[]}/></div></main>;
}
