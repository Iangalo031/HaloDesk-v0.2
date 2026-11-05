import Link from 'next/link';
import { notFound } from 'next/navigation';
import Chat from '@/components/Chat';
import { findBusiness,getServices } from '@/lib/db';
export const dynamic='force-dynamic';
export default async function BusinessChatPage({params,searchParams}:{params:Promise<{slug:string}>,searchParams:Promise<{embed?:string}>}){
  const {slug}=await params;const {embed}=await searchParams;
  const business=await findBusiness(slug);
  if(!business) return notFound();
  const services=await getServices(business.id);
  const embedded=embed==='1';
  const chat=<Chat slug={business.slug} name={business.name} category={business.category} description={business.description} services={services.map(s=>({name:s.name,price:s.price,currency:s.currency,duration_minutes:s.duration_minutes}))} embedded={embedded}/>;
  if(embedded) return <main className="iframe-page">{chat}</main>;
  return <main className="demo-page"><nav className="navbar demo-nav"><Link className="brand" href="/"><span className="brand-mark">✳</span> HaloDesk</Link><Link href="/">← Back to website</Link></nav><div className="demo-main"><div className="demo-copy"><div className="eyebrow"><span className="pulse-dot"/> BUSINESS CHAT · {business.category.toUpperCase()}</div><h1>Meet your new<br/><span className="gradient-text">AI receptionist.</span></h1><p>Ask about services, available times, or request an appointment. Every confirmed appointment is validated by the database.</p><div className="demo-tip">{services.length?`✦ Try: “Can I book ${services[0].name} tomorrow?”`:'Ask a question. Staff can confirm details that have not been published.'}</div><div className="demo-service"><h3>Business services</h3>{services.map(s=><div className="service-item" key={s.id}><span>{s.name}<small>{s.duration_minutes} min</small></span><strong>{s.currency} {Number(s.price).toLocaleString('en-PH')}</strong></div>)}</div></div>{chat}</div></main>;
}
