import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {DateTime} from 'luxon';
import {db} from '@/lib/db';
import {getOwner,ownerBusiness} from '@/lib/owner-auth';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import UsageNotice from '@/components/UsageNotice';
import SetupChecklist from '@/components/SetupChecklist';
import {readBrainSummary} from '@/lib/business-brain';
import {readBookingCalendar} from '@/lib/booking';
import {businessUsage} from '@/lib/usage';
import {usageState} from '@/lib/ai-usage-model';
import styles from '@/components/owner-workspace.module.css';

export const dynamic='force-dynamic';

export default async function OwnerBusinessPage({params}:{params:Promise<{slug:string}>}){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(owner.force_password_change)redirect('/owner/change-password');
  const {slug}=await params;
  const access=await ownerBusiness(slug);
  if(!access)notFound();

  const business=access.business,sql=db(),base='/owner/'+slug;
  const today=DateTime.now().setZone(business.timezone).startOf('day');
  const start=today.toUTC().toISO(),end=today.plus({days:1}).toUTC().toISO();
  const [attention,appointments,ai,summary,calendar,usage]=await Promise.all([
    sql`SELECT c.session_id,r.id AS ticket,left(latest.content,110) AS preview,count(*) OVER()::int AS total
      FROM chat_controls c JOIN LATERAL (
        SELECT role,content,created_at FROM messages
        WHERE business_id=c.business_id AND session_id=c.session_id ORDER BY id DESC LIMIT 1
      ) latest ON latest.role='user'
      LEFT JOIN live_chat_requests r ON r.business_id = c.business_id AND r.session_id = c.session_id AND r.status = 'active'
      WHERE c.business_id=${business.id} AND c.mode='human'
      ORDER BY latest.created_at DESC LIMIT 4`,
    sql`SELECT a.id,s.name AS service,to_char(a.starts_at AT TIME ZONE ${business.timezone},'FMHH12:MI AM') AS local_time,
        count(*) OVER()::int AS total
      FROM appointments a JOIN services s ON s.id=a.service_id AND s.business_id=a.business_id
      WHERE a.business_id=${business.id} AND a.status='confirmed'
        AND a.starts_at>=${start}::timestamptz AND a.starts_at<${end}::timestamptz
      ORDER BY a.starts_at,a.id LIMIT 4`,
    sql`SELECT count(DISTINCT session_id)::int AS total FROM messages
      WHERE business_id=${business.id} AND role='assistant'
        AND created_at>=${start}::timestamptz AND created_at<${end}::timestamptz`,
    readBrainSummary(business.id,owner.id),
    readBookingCalendar(business.id),
    businessUsage(business),
  ]);

  return <OwnerWorkspace business={business} ownerName={owner.display_name} section="today" title="Today" description={`A quick look at what needs your attention at ${business.name}.`}>
    <SetupChecklist slug={slug} summary={summary} calendar={calendar} aiPaused={usageState(usage)==='paused'}/>
    <div className={styles.metrics}>
      <article className={styles.metric}><span>Needs your attention</span><strong>{attention[0]?.total??0}</strong><small>Staff chats awaiting a reply</small></article>
      <article className={styles.metric}><span>Appointments today</span><strong>{appointments[0]?.total??0}</strong><small>Confirmed bookings</small></article>
      <article className={styles.metric}><span>AI conversations today</span><strong>{ai[0]?.total??0}</strong><small>With an AI reply today</small></article>
    </div>
    <div className={styles.panels}>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><h2>Needs your attention</h2><Link href={base+'/live-chat'}>Open Live Chat →</Link></div>
        {attention.length?<ul>{attention.map(chat=><li key={chat.session_id}><Link href={chat.ticket ? base+'/live-chat?ticket='+chat.ticket : base+'/conversations/'+chat.session_id}><strong>Customer waiting for staff</strong></Link><small>{chat.preview}</small></li>)}</ul>:<p className={styles.empty}>No staff chats awaiting a reply.</p>}
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><h2>Today’s schedule</h2><Link href={base+'/bookings'}>View calendar →</Link></div>
        {appointments.length?<ul>{appointments.map(booking=><li key={booking.id}><strong>{booking.local_time} · {booking.service}</strong><small>Confirmed</small></li>)}</ul>:<p className={styles.empty}>No confirmed appointments today.</p>}
      </section>
    </div>
    <UsageNotice slug={slug} initial={usage}/>
  </OwnerWorkspace>;
}
