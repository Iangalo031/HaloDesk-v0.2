import {notFound, redirect} from 'next/navigation';
import {getOwner} from '@/lib/owner-auth';
import {liveChatAccess} from '@/lib/live-chat';
import {supportId} from '@/lib/live-chat-model';
import OwnerWorkspace from '@/components/OwnerWorkspace';
import LiveChatDesk from '@/components/LiveChatDesk';

export const dynamic = 'force-dynamic';

export default async function LiveChatPage({params, searchParams}: {
  params: Promise<{slug: string}>; searchParams: Promise<{ticket?: string}>;
}) {
  const [{slug}, {ticket}, user] = await Promise.all([params, searchParams, getOwner()]);
  if (!user) redirect('/owner/login');
  if (user.force_password_change) redirect('/owner/change-password');
  const access = await liveChatAccess(slug, user);
  if (!access) notFound();
  return <OwnerWorkspace business={access.business} ownerName={user.display_name} section="live"
    agent={access.role === 'agent'} title="Live Chat" description="Accept customer requests and reply from the same conversation.">
    <LiveChatDesk slug={slug} selected={typeof ticket === 'string' && supportId.test(ticket) ? ticket : ''} owner={access.role === 'owner'}/>
  </OwnerWorkspace>;
}
