import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getOwner } from '@/lib/owner-auth';
import {googleOwnerConfiguration} from '@/lib/google-owner';
import {ownerBetaEligible} from '@/lib/owner-beta';
import {previewConfiguration} from '@/lib/preview-config';
import {GoogleOwnerAction, GoogleOwnerMessage} from '@/components/GoogleOwnerAction';
import OwnerAccountSettings from '@/components/OwnerAccountSettings';
import styles from '@/components/workspace-settings.module.css';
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
    <div className="dash-title">
      <div><div className="eyebrow">MY BUSINESSES</div><h1>Welcome, {owner.display_name}<span className="gradient-text">.</span></h1></div>
      <div className="dashboard-actions">
        <OwnerAccountSettings canChangePassword={!!owner.password_hash} googleAction={linkedGoogle===false?<GoogleOwnerAction link/>:null}/>
      </div>
    </div>
    <GoogleOwnerMessage status={googleStatus} reference={params.ref}/>
    <p><Link className="btn btn-secondary" href="/owner/setup">Set up a trial business →</Link> <small>One workspace · 14 days · 30 AI conversations</small></p>
    {agentWorkspaces.length>0 && <section className="dash-table">
      <div className="table-heading"><h2>Live Chat workspaces</h2></div>
      <ul>{agentWorkspaces.map(b => <li key={b.slug}>
        <Link className="table-link" href={`/owner/${b.slug}/live-chat`}>{b.name} · Open Live Chat ↗</Link>
      </li>)}</ul>
    </section>}
    {showPreview&&<p><Link className="table-link" href="/#businessUrl">Try a website with AI ↗</Link>{' · '}<Link className="table-link" href="/?upload=1">Analyze business files ↗</Link></p>}
    <section className="dash-metrics"><div><span>My businesses</span><strong>{rows.length}</strong><small>Assigned to your account</small></div><div><span>Chat messages</span><strong>{rows.reduce((n,b)=>n+Number(b.messages),0)}</strong><small>All my businesses</small></div><div><span>Confirmed bookings</span><strong>{rows.reduce((n,b)=>n+Number(b.appointments),0)}</strong><small>All my businesses</small></div></section>
    <section className="dash-table"><div className="table-heading"><h2>Business workspaces</h2></div>
      {rows.length>0&&<ul className={styles.workspaceList}>{rows.map(b=><li className={styles.workspaceRow} key={b.id}>
        <div className={styles.workspaceIdentity}><strong>{b.name}</strong>
          <small>{b.category} · {b.messages} messages · {b.appointments} bookings{b.active?'':' · Inactive'}</small>
        </div>
        <div className={styles.workspaceLinks}>
          <Link className="btn btn-secondary" href={`/owner/${b.slug}/settings`}>Settings</Link>
          <Link className="btn btn-secondary" href={`/owner/${b.slug}/brain`}>Business Brain</Link>
          <Link className="btn" href={`/owner/${b.slug}`}>Open workspace →</Link>
        </div>
      </li>)}</ul>}
      {rows.length===0&&<p className="dashboard-empty">No business workspaces assigned. <Link href="/owner/facebook">Connect your Facebook Page</Link> to start, or ask a HaloDesk administrator to assign a workspace to <code>{owner.id}</code>.</p>}
    </section>
  </div></main>;
}
