import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getOwner } from '@/lib/owner-auth';
import {googleOwnerConfiguration} from '@/lib/google-owner';
import {ownerBetaEligible} from '@/lib/owner-beta';
import {previewConfiguration} from '@/lib/preview-config';
import {GoogleOwnerAction, GoogleOwnerMessage} from '@/components/GoogleOwnerAction';
import OwnerControls from '@/components/OwnerControls';
import {publicSignupEnabled} from '@/lib/owner-onboarding';
export const dynamic='force-dynamic';
export default async function OwnerDashboard({searchParams}: {searchParams: Promise<{google?: string;ref?:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const sql=db();
  const params=await searchParams,googleStatus=params.google;
  const showPreview=previewConfiguration().ownerEnabled&&(ownerBetaEligible(owner.email)||publicSignupEnabled());
  const linkedGoogle=googleOwnerConfiguration() ? (await sql`SELECT 1 FROM owner_oauth_identities WHERE owner_user_id=${owner.id} AND provider='google' AND revoked_at IS NULL`).length>0 : null;
  const rows=await sql`SELECT b.id,b.slug,b.name,b.category,b.active,
    (SELECT COUNT(*)::int FROM appointments a WHERE a.business_id=b.id AND a.status='confirmed') AS appointments,
    (SELECT COUNT(*)::int FROM messages m WHERE m.business_id=b.id) AS messages
    FROM businesses b JOIN business_memberships x ON x.business_id=b.id
    WHERE x.owner_user_id=${owner.id} AND x.role='owner' AND x.active=true ORDER BY b.name LIMIT 100`;
  const agentWorkspaces = await sql`
    SELECT b.slug, b.name FROM businesses b JOIN live_chat_operators o ON o.business_id = b.id
    WHERE o.user_id = ${owner.id} AND o.role = 'agent' AND b.active ORDER BY b.name LIMIT 100
  `;
  if(!rows.length&&!agentWorkspaces.length&&publicSignupEnabled())redirect('/owner/setup');
  return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></Link><span className="dashboard-role">Business owner portal</span></nav>
    <div className="dash-title"><div><div className="eyebrow">MY BUSINESSES</div><h1>Welcome, {owner.display_name}<span className="gradient-text">.</span></h1><p>Your services, AI receptionist, and appointments — only for your assigned businesses.</p></div><div className="owner-head-actions"><Link className="table-link" href="/owner/facebook">Facebook sign-in &amp; Pages</Link>{owner.password_hash&&<Link className="table-link" href="/owner/change-password">Change password</Link>}<OwnerControls/></div></div>
    <GoogleOwnerMessage status={googleStatus} reference={params.ref}/>
    <p><Link className="btn btn-secondary" href="/owner/setup">Set up a trial business →</Link> <small>One workspace · 14 days · 30 AI conversations</small></p>
    {agentWorkspaces.length>0 && <section className="dash-table">
      <div className="table-heading"><h2>Live Chat workspaces</h2></div>
      <ul>{agentWorkspaces.map(b => <li key={b.slug}>
        <Link className="table-link" href={`/owner/${b.slug}/live-chat`}>{b.name} · Open Live Chat ↗</Link>
      </li>)}</ul>
    </section>}
    {linkedGoogle===false&&<GoogleOwnerAction link/>}
    {showPreview&&<p><Link className="table-link" href="/#businessUrl">Try a website with AI ↗</Link>{' · '}<Link className="table-link" href="/?upload=1">Analyze business files ↗</Link></p>}
    <section className="dash-metrics"><div><span>My businesses</span><strong>{rows.length}</strong><small>Assigned to your account</small></div><div><span>Chat messages</span><strong>{rows.reduce((n,b)=>n+Number(b.messages),0)}</strong><small>All my businesses</small></div><div><span>Confirmed bookings</span><strong>{rows.reduce((n,b)=>n+Number(b.appointments),0)}</strong><small>All my businesses</small></div></section>
    <section className="dash-table"><div className="table-heading"><h2>My business accounts</h2><span>{rows.length} assigned</span></div><div className="table-scroll"><table><thead><tr><th>Business</th><th>Category</th><th>Messages</th><th>Bookings</th><th>Workspace</th><th>Appointments</th><th>Staff</th><th>Conversations</th><th>Chat</th></tr></thead><tbody>{rows.map(b=><tr key={b.id}><td><strong>{b.name}</strong></td><td>{b.category}</td><td>{b.messages}</td><td>{b.appointments}</td><td><Link className="table-link" href={`/owner/${b.slug}`}>Open workspace ↗</Link></td><td><Link className="table-link" href={`/owner/${b.slug}/bookings`}>View ↗</Link></td><td><Link className="table-link" href={`/owner/${b.slug}/staff`}>Team ↗</Link></td><td><Link className="table-link" href={`/owner/${b.slug}/conversations`}>Inbox ↗</Link></td><td><Link className="table-link" target="_blank" href={`/b/${b.slug}`}>Open ↗</Link></td></tr>)}</tbody></table></div>{rows.length===0&&!agentWorkspaces.length&&<p className="dashboard-empty">No businesses assigned yet. <Link href="/owner/facebook">Connect your Facebook Page</Link>, review its information, then create a business workspace. For an existing HaloDesk business, ask its platform administrator to assign your account. Your account ID: <code>{owner.id}</code>.</p>}</section>
    <div className="dash-note">Manage your business knowledge, customer conversations and appointments here.</div>
  </div></main>;
}
