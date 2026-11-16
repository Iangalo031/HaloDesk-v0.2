import type {ReactNode} from 'react';
import LiveChatProvider from '@/components/LiveChatProvider';

export default async function BusinessWorkspaceLayout({children, params}: {children: ReactNode; params: Promise<{slug: string}>}) {
  const {slug} = await params;
  return <LiveChatProvider key={slug} slug={slug}>{children}</LiveChatProvider>;
}
