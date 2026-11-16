'use client';

import {useRef, useState, type FormEvent} from 'react';
import type {FollowUpKind} from '@/lib/live-chat-model';
import styles from './live-chat.module.css';

type Props = {
  slug: string;
  session: string;
  customer?: boolean;
  initialKind: FollowUpKind;
  onSaved: () => void;
  onCancel: () => void;
};

export default function LiveChatFollowUpForm({slug, session, customer, initialKind, onSaved, onCancel}: Props) {
  const [kind, setKind] = useState<FollowUpKind>(initialKind);
  const [details, setDetails] = useState('');
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = useRef('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    id.current ||= crypto.randomUUID();
    try {
      const response = await fetch(customer ? '/api/chat/live-chat' : '/api/owner/follow-ups', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: customer ? 'follow-up' : 'create', slug, session_id: session,
          id: id.current, kind, details, contact, consent}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the request. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.followForm} onSubmit={submit} aria-label="Follow-up request">
    <label>Request type<select value={kind} onChange={event => setKind(event.target.value as FollowUpKind)}>
      <option value="quote">Quote</option><option value="callback">Support follow-up</option>
    </select></label>
    <label>What can the team help with?
      <textarea value={details} onChange={event => setDetails(event.target.value)} rows={2} maxLength={600} required/>
    </label>
    <label>Email or phone {customer ? '' : '(optional)'}
      <input value={contact} onChange={event => setContact(event.target.value)} required={customer} maxLength={160}
        placeholder="Where the team can reply"/>
    </label>
    {customer && <label className={styles.consent}>
      <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} required/>
      The business can contact me about this request.
    </label>}
    <div className={styles.formActions}>
      <button className="btn" disabled={busy} type="submit">{busy ? 'Saving…' : 'Save request'}</button>
      <button className="btn btn-secondary" disabled={busy} type="button" onClick={onCancel}>Cancel</button>
    </div>
    {error && <span className={styles.error} role="alert">{error}</span>}
  </form>;
}
