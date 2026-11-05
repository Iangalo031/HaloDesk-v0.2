import Link from 'next/link';
import { notFound,redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getOwner, ownerBusiness } from '@/lib/owner-auth';
import BusinessSettings from '@/components/BusinessSettings';
import OwnerLiveInbox from '@/components/OwnerLiveInbox';
import SmartImport from '@/components/SmartImport';
import BusinessFaqs from '@/components/BusinessFaqs';
import UsageNotice from '@/components/UsageNotice';
import LearningCenter from '@/components/LearningCenter';
import OwnerNotificationSettings from '@/components/OwnerNotificationSettings';
export const dynamic='force-dynamic';
export default async function OwnerBusinessPage({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();
  const b=access.business,sql=db();
  const services=await sql`SELECT id,name,description,duration_minutes,price,currency,active FROM services WHERE business_id=${b.id} ORDER BY name`;
  const informational=await sql`SELECT id,name,description,price_mode,price_text,duration_mode,duration_text FROM service_import_notes WHERE business_id=${b.id} ORDER BY name LIMIT 100`;
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/owner"><span className="brand-mark">✳</span> HaloDesk</Link><Link href="/owner" className="table-link">← My businesses</Link></nav>
    <header className="setting-title"><div className="eyebrow">MY BUSINESS SETTINGS</div><h1>{b.name}</h1><p><code>/b/{b.slug}</code> · <Link href={`/b/${b.slug}`} target="_blank" className="table-link">Preview chatbot ↗</Link> · <Link href={`/owner/${b.slug}/bookings`} className="table-link">View appointments ↗</Link> · <Link href={`/owner/${b.slug}/conversations`} className="table-link">View conversations ↗</Link> · <Link href={`/owner/${b.slug}/staff`} className="table-link">Manage staff ↗</Link></p></header>
    <UsageNotice slug={b.slug}/>
    <OwnerLiveInbox slug={b.slug} compact/>
    <div className="v4-two-panels"><SmartImport slug={b.slug}/><OwnerNotificationSettings slug={b.slug}/></div>
    <BusinessFaqs slug={b.slug}/>
    <LearningCenter slug={b.slug}/>
    <section className="settings-card"><h2>Informational services · not auto-bookable</h2><p>Imported services with unknown/variable price or duration appear here and in AI answers, without inventing a free price or appointment slot.</p>{informational.length?<ul>{informational.map(x=><li key={x.id}><strong>{x.name}</strong> — {x.price_text||x.price_mode}; {x.duration_text||x.duration_mode}</li>)}</ul>:<p>No informational services yet.</p>}</section>
    <BusinessSettings apiBase="/api/owner" key={b.slug} initial={{slug:b.slug,name:b.name,category:b.category,description:b.description,instructions:b.instructions,timezone:b.timezone,open_time:String(b.open_time).slice(0,5),close_time:String(b.close_time).slice(0,5),open_days:b.open_days}} initialServices={services.map(s=>({id:s.id,name:s.name,description:s.description,duration_minutes:Number(s.duration_minutes),price:String(s.price),currency:String(s.currency),active:s.active}))}/>
  </div></main>;
}
