import {notFound, redirect} from 'next/navigation';
import {getOwner} from '@/lib/owner-auth';
import {liveChatAccess} from '@/lib/live-chat';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import LiveChatFollowUps from '@/components/LiveChatFollowUps';

export const dynamic = 'force-dynamic';

export default async function FollowUpsPage({params}: {params: Promise<{slug: string}>}) {
  const [{slug}, user] = await Promise.all([params, getOwner()]);
  if (!user) redirect('/owner/login');
  if (user.force_password_change) redirect('/owner/change-password');
  const access = await liveChatAccess(slug, user);
  if (!access) notFound();
  return <OwnerWorkspace business={access.business} ownerName={user.display_name} section="follow-ups"
    agent={access.role === 'agent'} title="Follow-ups" description="Follow up on quotes and support requests, then record the outcome.">
    <LiveChatFollowUps slug={slug} owner={access.role === 'owner'}/>
  </OwnerWorkspace>;
}
