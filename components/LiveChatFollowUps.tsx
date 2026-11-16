'use client';

import Link from 'next/link';
import {useCallback, useEffect, useState} from 'react';
import type {FollowUpKind, FollowUpStatus} from '@/lib/live-chat-model';
import styles from './live-chat.module.css';

type Record = {
  id: string; session_id: string; kind: FollowUpKind; details: string;
  contact: string | null; status: FollowUpStatus; created_at: string; has_transcript: boolean;
};

export default function LiveChatFollowUps({slug, owner}: {slug: string; owner: boolean}) {
  const [items, setItems] = useState<Record[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/owner/follow-ups?slug=' + encodeURIComponent(slug), {cache: 'no-store'});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems(data.followUps ?? []);
      setLoaded(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load follow-ups.');
    }
  }, [slug]);

  useEffect(() => {void load();}, [load]);

  async function update(id: string, status: FollowUpStatus) {
    setBusy(id);
    setError('');
    try {
      const response = await fetch('/api/owner/follow-ups', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug, action: 'update', id, status}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the request.');
    } finally { setBusy(''); }
  }

  return <section className={styles.panel} aria-label="Saved follow-ups">
    <div className={styles.toolbar}><h2>Requests</h2>
      <button className="btn btn-secondary" type="button" onClick={() => void load()}>Refresh</button></div>
    {!items.length && <p>{loaded ? 'Quote and support requests will appear here.' : 'Loading follow-ups…'}</p>}
    <ul className={styles.records}>{items.map(item => <li key={item.id}>
      <div><strong>{item.kind === 'quote' ? 'Quote request' : 'Support follow-up'}</strong>
        <p>{item.details}</p>
        {item.contact && <p>{item.contact}</p>}
        <small>{new Date(item.created_at).toLocaleString()}</small>
        {owner && item.has_transcript && <> · <Link className="table-link" href={`/owner/${slug}/conversations/${item.session_id}`}>Open conversation</Link></>}
      </div>
      <select className={styles.statusSelect} value={item.status} disabled={busy === item.id}
        aria-label={`Status for ${item.details.slice(0, 40)}`}
        onChange={event => void update(item.id, event.target.value as FollowUpStatus)}>
        <option value="new">New</option><option value="contacted">Contacted</option>
        <option value="booked">Booked</option><option value="closed">Closed</option>
      </select>
    </li>)}</ul>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
