'use client';

import {useEffect, useRef, useState} from 'react';
import {liveChatStatuses, type FollowUpKind, type LiveChatStatus} from '@/lib/live-chat-model';
import LiveChatFollowUpForm from './LiveChatFollowUpForm';
import styles from './live-chat.module.css';

function customerStatus(status: LiveChatStatus, filipino: boolean, retail: boolean) {
  const help = retail ? 'products, sizes, and shop policies' : 'services, prices, and business hours';
  const tulong = retail ? 'products, sizes, at shop policies' : 'services, presyo, at business hours';
  switch (status) {
    case 'waiting':
    case 'busy':
      return filipino
        ? 'May kausap pa ang mga agent. Puwede ka pang magtanong sa AI o mag-iwan ng follow-up.'
        : 'The team is helping other customers. You can keep asking the AI or leave a follow-up.';
    case 'offered':
      return filipino ? 'May available na agent. Hinihintay na tanggapin niya ang chat.' : 'An agent has been notified. Waiting for them to accept.';
    case 'offline':
      return filipino ? `Walang available na agent ngayon. Matutulungan pa rin kita sa ${tulong}. Puwede ka ring mag-iwan ng follow-up.`
        : `No agent is available right now. I can still help with ${help}. You can also leave a follow-up.`;
    case 'timed_out':
      return filipino ? `Walang agent na nakatanggap sa oras na ito. Puwede pa kitang tulungan sa ${tulong}, o mag-iwan ka ng follow-up.`
        : `The team couldn't accept in time. I can still help with ${help}, or you can leave a follow-up.`;
    case 'closed':
      return filipino ? 'Puwede mo nang ituloy ang usapan sa AI.' : 'You can continue the conversation with the AI.';
    default:
      return '';
  }
}

type Props = {
  slug: string; session: string; mode: 'ai' | 'human'; status: LiveChatStatus;
  onStatus: (status: LiveChatStatus) => void; onAgentJoined: () => void;
  filipino: boolean; retail: boolean; disabled: boolean;
};

export default function CustomerLiveChat({slug, session, mode, status, onStatus, onAgentJoined, filipino, retail, disabled}: Props) {
  const [requesting, setRequesting] = useState(false);
  const [form, setForm] = useState<FollowUpKind | null>(null);
  const [notice, setNotice] = useState('');
  const waiting = status === 'waiting' || status === 'offered';
  const unavailable = status === 'offline' || status === 'busy' || status === 'timed_out';
  const actionPending = useRef(false);
  const statusChange = useRef(onStatus);
  const agentJoined = useRef(onAgentJoined);
  statusChange.current = onStatus;
  agentJoined.current = onAgentJoined;

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    let polling = false;
    async function check() {
      if (polling || actionPending.current || document.visibilityState === 'hidden') return;
      polling = true;
      try {
        const response = await fetch('/api/chat/live-chat', {
          method: 'POST', signal: controller.signal, headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({action: 'status', slug, session_id: session}),
        });
        const data = await response.json();
        if (response.ok && !controller.signal.aborted && !actionPending.current && liveChatStatuses.includes(data.status)) {
          statusChange.current(data.status);
          if (data.status === 'active') agentJoined.current();
        }
      } catch { /* A disconnected browser will check again while the chat is waiting. */ }
      finally { polling = false; }
    }
    if (status === 'idle' || waiting || status === 'active') void check();
    const timer = waiting || status === 'active' ? window.setInterval(check, 4500) : undefined;
    return () => { controller.abort(); if (timer !== undefined) clearInterval(timer); };
  }, [session, slug, waiting, status]);

  async function request(action: 'request' | 'cancel') {
    if (!session || actionPending.current) return;
    actionPending.current = true;
    setRequesting(true);
    setNotice('');
    try {
      const response = await fetch('/api/chat/live-chat', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, slug, session_id: session}),
      });
      const data = await response.json();
      if (!response.ok || !liveChatStatuses.includes(data.status)) throw new Error('Live Chat is temporarily unavailable.');
      onStatus(data.status);
      if (data.status === 'active') onAgentJoined();
    } catch {
      setNotice(filipino
        ? 'Hindi makakonekta sa Live Chat ngayon. Puwede ka pang magtanong dito o mag-iwan ng follow-up.'
        : 'Live Chat is temporarily unavailable. You can keep asking here or leave a follow-up.');
    } finally {
      actionPending.current = false;
      setRequesting(false);
    }
  }

  const statusText = customerStatus(status, filipino, retail);
  return <>
    {notice && <p className={styles.chatNotice} role="status">{notice}</p>}
    {statusText && mode === 'ai' && <p className={styles.chatNotice} role="status">{statusText}</p>}
    <div className={styles.supportActions} aria-label="Contact the business">
      {mode === 'ai' && <button type="button" disabled={requesting || !session || disabled}
        onClick={() => void request(waiting ? 'cancel' : 'request')}>
        {requesting ? 'Checking availability…' : waiting ? 'Stop waiting' : 'Talk to an agent'}
      </button>}
      {!form && <button type="button" disabled={!session} onClick={() => {setNotice(''); setForm('quote');}}>Request a quote</button>}
      {!form && (waiting || unavailable || notice) && <button type="button" disabled={!session}
        onClick={() => {setNotice(''); setForm('callback');}}>Leave a follow-up</button>}
    </div>
    {form && <div className={styles.chatFormPanel}><LiveChatFollowUpForm customer slug={slug} session={session}
      initialKind={form} onCancel={() => setForm(null)} onSaved={() => {
        setForm(null);
        setNotice(filipino ? 'Naipasa ang request mo sa team.' : 'Your request has been saved for the team.');
      }}/></div>}
  </>;
}
