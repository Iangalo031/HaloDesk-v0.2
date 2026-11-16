'use client';

import Link from 'next/link';
import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import type {LiveChatTicket, LiveChatStatus} from '@/lib/live-chat-model';
import type {MessageMedia} from '@/lib/product-media';
import AssistantMessage from './AssistantMessage';
import LiveChatFollowUpForm from './LiveChatFollowUpForm';
import LiveChatTeam from './LiveChatTeam';
import {useLiveChatOverview} from './LiveChatProvider';
import styles from './live-chat.module.css';

type Message = {id: string; role: 'user' | 'assistant' | 'staff'; content: string; delivery_status?:string; delivery_error?:string} & MessageMedia;
const channelNames={messenger:'Messenger',instagram:'Instagram',whatsapp:'WhatsApp'};
const deliveryLabels:Record<string,string>={queued:'Queued for delivery',sending:'Sending',sent:'Accepted by Meta',
  failed:'Delivery failed',delivery_unknown:'Delivery unconfirmed'};

const labels: Partial<Record<LiveChatStatus, string>> = {
  waiting: 'Waiting for an agent', offered: 'Awaiting acceptance', active: 'In Live Chat',
  closed: 'Ended', offline: 'No available agent', timed_out: 'Offer expired',
};

export default function LiveChatDesk({slug, selected, owner}: {slug: string; selected: string; owner: boolean}) {
  const overview = useLiveChatOverview();
  const [tickets, setTickets] = useState<LiveChatTicket[]>([]);
  const [thread, setThread] = useState<{ticket: LiveChatTicket; messages: Message[]} | null>(null);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const base = `/owner/${slug}/live-chat`;
  const revision = useRef({selected: '', cursor: ''});
  const selection = useRef(selected);
  const replyId = useRef('');
  const lastRead = useRef('');
  selection.current = selected;
  const current = thread?.ticket.id === selected ? thread : null;

  const load = useCallback(async (signal?: AbortSignal) => {
    const target = `/api/owner/live-chat?slug=${encodeURIComponent(slug)}`;
    const cursor = revision.current.selected === selected ? revision.current.cursor : '';
    try {
      const responses = await Promise.all([
        fetch(target, {cache: 'no-store', signal}),
        selected ? fetch(target + '&ticket=' + encodeURIComponent(selected) + '&revision=' + encodeURIComponent(cursor), {cache: 'no-store', signal}) : null,
      ]);
      const queue = await responses[0].json();
      if (signal?.aborted || selection.current !== selected) return;
      if (!responses[0].ok) throw new Error(queue.error);
      setTickets(queue.tickets ?? []);
      if (!responses[1]) return;
      const details = await responses[1].json();
      if (signal?.aborted || selection.current !== selected) return;
      if (!responses[1].ok) {
        setThread(null);
        revision.current = {selected: '', cursor: ''};
        throw new Error(details.error);
      }
      revision.current = {selected, cursor: details.revision};
      setThread(previous => ({
        ticket: details.ticket,
        messages: details.unchanged && previous?.ticket.id === selected ? previous.messages : (details.messages ?? []),
      }));
    } catch (error) {
      if (!signal?.aborted && selection.current === selected) setNotice(error instanceof Error ? error.message : 'Could not refresh Live Chat.');
    }
  }, [slug, selected]);

  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function refresh() {
      if (reading || document.visibilityState === 'hidden') return;
      reading = true;
      try { await load(controller.signal); } finally { reading = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [load]);

  useEffect(() => {
    setDraft(''); setFollowUp(false); setNotice('');
    replyId.current = '';
  }, [selected]);

  useEffect(() => {
    const last = thread?.messages.at(-1)?.id;
    if (!last || thread?.ticket.id !== selected || thread.ticket.status !== 'active' || !thread.ticket.mine) return;
    const key = selected + ':' + last;
    if (lastRead.current === key) return;
    lastRead.current = key;
    void fetch('/api/owner/live-chat', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({slug, action: 'read', ticket: selected, message_id: String(last)}),
    }).then(response => {
      if (!response.ok && lastRead.current === key) lastRead.current = '';
    }).catch(() => { if (lastRead.current === key) lastRead.current = ''; });
  }, [thread, selected, slug]);

  async function action(kind: 'accept' | 'decline' | 'reply' | 'close') {
    if (!selected || busy) return;
    setBusy(true);
    setNotice('');
    if (kind === 'reply') replyId.current ||= crypto.randomUUID();
    try {
      const response = await fetch('/api/owner/live-chat', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug, action: kind, ticket: selected, content: draft, reply_id: replyId.current}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (kind === 'reply') { setDraft(''); replyId.current = ''; }
      if (kind === 'close') { setFollowUp(false); setNotice('Live Chat ended. The customer can continue with the AI.'); }
      if (kind === 'decline') setNotice('Offer declined. HaloDesk will look for another available agent.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update the request.');
    } finally {
      await load();
      await overview?.refresh().catch(() => {});
      setBusy(false);
    }
  }

  async function changeAvailability() {
    if (!overview || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await overview.refresh(!overview.overview?.available);
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not change availability.');
    } finally {setBusy(false);}
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (draft.trim()) void action('reply');
  }

  return <>
    <div className={styles.toolbar}>
      <span className={overview?.overview?.available ? styles.online : styles.away}>
        {overview?.overview?.available ? 'Available for requests' : 'Away'}
      </span>
      <button className="btn" type="button" disabled={busy || !overview?.overview} onClick={() => void changeAvailability()}>
        {overview?.overview?.available ? 'Go away' : 'Go available'}
      </button>
    </div>
    <div className={styles.queue}>
      <aside className={styles.queueList} aria-label="Live Chat queue">
        {tickets.length ? tickets.map(ticket => <Link key={ticket.id} href={base + '?ticket=' + ticket.id}
          aria-current={ticket.id === selected ? 'page' : undefined}>
          <strong>{labels[ticket.status] ?? 'Live Chat'}</strong>
          <small>{ticket.channel?channelNames[ticket.channel]:'Website'} · {ticket.mine ? 'Assigned to you' : ticket.agent_name ?? 'Unassigned'}</small>
          <time dateTime={ticket.created_at}>{new Date(ticket.created_at).toLocaleString()}</time>
        </Link>) : <div className={styles.panel}><p>Requests from customers who ask to speak with a person will appear here.</p></div>}
      </aside>
      <section className={styles.panel} aria-label="Live Chat conversation">
        {current ? <>
          <h2>{labels[current.ticket.status] ?? 'Conversation'}</h2>
          <p>{current.ticket.mine ? 'Assigned to you' : current.ticket.agent_name ?? 'Awaiting assignment'}</p>
          <div className={styles.requestActions}>
            {owner && current.ticket.channel && ['offline','timed_out'].includes(current.ticket.status) &&
              <Link className="table-link" href={`/owner/${slug}/conversations/${current.ticket.session_id}`}>Open channel conversation →</Link>}
            {current.ticket.mine && current.ticket.status === 'offered' && <>
              <button className="btn" type="button" disabled={busy} onClick={() => void action('accept')}>Accept chat</button>
              <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void action('decline')}>Decline</button>
            </>}
            {(owner || current.ticket.mine) && ['waiting', 'offered', 'active'].includes(current.ticket.status) &&
              <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void action('close')}>End request</button>}
            {(owner || (current.ticket.mine && ['active', 'closed'].includes(current.ticket.status))) && <button className="btn btn-secondary" type="button"
              onClick={() => setFollowUp(value => !value)}>Mark for follow-up</button>}
          </div>
          <div className={styles.thread} aria-label="Conversation history">
            {current.messages.length ? current.messages.map(message => <article key={message.id}>
              <strong>{message.role === 'user' ? 'Customer' : message.role === 'staff' ? 'Your team' : 'AI receptionist'}</strong>
              {message.role === 'assistant'
                ? <AssistantMessage content={message.content} products={message.product_cards} galleries={message.gallery_cards}/>
                : <p>{message.content}</p>}
              {message.role==='staff'&&message.delivery_status&&<small>
                {deliveryLabels[message.delivery_status]??message.delivery_status}{message.delivery_error?' · '+message.delivery_error:''}
              </small>}
            </article>) : <p>The customer requested a live agent.</p>}
          </div>
          {current.ticket.mine && current.ticket.status === 'active' && <form className={styles.reply} onSubmit={send}>
            <input aria-label="Reply to customer" value={draft} onChange={event => setDraft(event.target.value)} maxLength={1600}/>
            <button className="btn" type="submit" disabled={busy || !draft.trim()}>Send</button>
          </form>}
          {followUp && <LiveChatFollowUpForm key={current.ticket.id} slug={slug} session={current.ticket.session_id} initialKind="callback"
            onCancel={() => setFollowUp(false)} onSaved={() => {setFollowUp(false);setNotice('Saved to Follow-ups.');}}/>}
        </> : <p>Select a request to open the conversation.</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
    </div>
    {owner && <LiveChatTeam slug={slug}/>}
  </>;
}
