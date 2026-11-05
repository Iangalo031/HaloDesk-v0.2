import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import AdminControls from '@/components/AdminControls';
export const dynamic='force-dynamic';
export default async function Dashboard(){
  if(!await isAdmin()) redirect('/login');
  const sql=db();
  const businesses=await sql`SELECT b.id,b.slug,b.name,b.category,b.active,b.created_at,
    (SELECT COUNT(*)::int FROM appointments a WHERE a.business_id=b.id AND a.status='confirmed') AS appointments,
    (SELECT COUNT(*)::int FROM messages m WHERE m.business_id=b.id) AS messages
    FROM businesses b ORDER BY b.created_at DESC LIMIT 100`;
  const totalAppointments=businesses.reduce((acc,b)=>acc+Number(b.appointments),0);
  const totalMessages=businesses.reduce((acc,b)=>acc+Number(b.messages),0);
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></Link><span className="dashboard-role">Platform administrator</span></nav>
    <div className="dash-title"><div><div className="eyebrow">PLATFORM OVERVIEW</div><h1>Dashboard<span className="gradient-text">.</span></h1><p>Manage your businesses, chatbot demos, and booking activity.</p></div><div><AdminControls/><Link className="table-link bookings-nav" href="/dashboard/bookings">View appointments →</Link></div></div>
    <section className="dash-metrics"><div><span>Total businesses</span><strong>{businesses.length}</strong><small>Demo tenants and clients</small></div><div><span>AI messages</span><strong>{totalMessages}</strong><small>Persisted conversation turns</small></div><div><span>Confirmed bookings</span><strong>{totalAppointments}</strong><small>All-time confirmed</small></div></section>
    <section className="dash-table"><div className="table-heading"><h2>Businesses</h2><span>First 100 tenants</span></div>
    <div className="table-scroll"><table><thead><tr><th>Business</th><th>Category</th><th>Messages</th><th>Bookings</th><th>Status</th><th>Chat</th></tr></thead><tbody>{businesses.map(b=><tr key={b.id}><td><Link className="business-edit" href={`/dashboard/${b.slug}`}><strong>{b.name}</strong><small>Manage settings ↗</small></Link></td><td>{b.category}</td><td>{b.messages}</td><td>{b.appointments}</td><td><span className="status-green">{b.active?"● Active":"○ Inactive"}</span></td><td><Link className="table-link" target="_blank" href={`/b/${b.slug}`}>Open ↗</Link></td></tr>)}</tbody></table></div></section>
    <div className="dash-note">Billing is disabled. Assign an owner and configure access limits in each business workspace.</div>
  </div></main>;
}
