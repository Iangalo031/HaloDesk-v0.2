import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DateTime } from 'luxon';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
export const dynamic='force-dynamic';
export default async function Bookings(){
  if(!await isAdmin()) redirect('/login');
  const sql=db();const data=await sql`SELECT a.id,a.starts_at,a.status,a.customer_name,a.customer_phone,a.customer_email,b.name as business_name,b.timezone,s.name as service_name
    FROM appointments a JOIN businesses b ON a.business_id=b.id JOIN services s ON a.service_id=s.id ORDER BY a.starts_at DESC LIMIT 150`;
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/dashboard"><span className="brand-mark">✳</span> HaloDesk</Link><Link className="table-link" href="/dashboard">← Dashboard</Link></nav><div className="setting-title"><div className="eyebrow">APPOINTMENTS</div><h1>Recent bookings</h1><p>Last 150 bookings across businesses. Customer personal data: platform admin only.</p></div>
    <section className="dash-table"><div className="table-scroll"><table><thead><tr><th>Business</th><th>Service</th><th>Date / local time</th><th>Customer</th><th>Contact</th><th>Status</th></tr></thead><tbody>{data.map(row=><tr key={row.id}><td>{row.business_name}</td><td>{row.service_name}</td><td>{DateTime.fromJSDate(new Date(row.starts_at)).setZone(row.timezone).toFormat('dd LLL yyyy, hh:mm a')}</td><td>{row.customer_name}</td><td>{row.customer_phone}</td><td>{row.status}</td></tr>)}</tbody></table></div></section></div></main>;
}
