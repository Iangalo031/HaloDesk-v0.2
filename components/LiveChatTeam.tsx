'use client';

import {useState, type FormEvent} from 'react';
import styles from './live-chat.module.css';

type Agent = {id: string; display_name: string; email: string; available: boolean; force_password_change: boolean};
type SignIn = {email: string; temporaryPassword?: string};

export default function LiveChatTeam({slug}: {slug: string}) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [signIn, setSignIn] = useState<SignIn | null>(null);

  async function load() {
    try {
      const response = await fetch(`/api/owner/live-chat?slug=${encodeURIComponent(slug)}&team=1`, {cache: 'no-store'});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAgents(data.agents ?? []);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load agents.');
    }
  }

  async function act(action: 'add-agent' | 'remove-agent', userId?: string) {
    setBusy(true);
    setNotice('');
    setSignIn(null);
    try {
      const response = await fetch('/api/owner/live-chat', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug, action, name, email, user_id: userId}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (action === 'add-agent') {
        setSignIn(data);
        setName('');
        setEmail('');
      } else {
        setNotice('Agent access removed for this business.');
      }
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update the team.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy) void act('add-agent');
  }

  return <details className={`${styles.panel} ${styles.team}`} onToggle={event => {
    if (event.currentTarget.open) void load();
  }}>
    <summary>Manage chat agents</summary>
    <p>Agents sign in with their own account. They can handle assigned chats and this business’s follow-ups.</p>
    <form className={styles.teamForm} onSubmit={submit}>
      <label>Name<input required minLength={2} maxLength={90} value={name} onChange={event => setName(event.target.value)}/></label>
      <label>Email<input required type="email" value={email} onChange={event => setEmail(event.target.value)}/></label>
      <button type="submit" className="btn" disabled={busy}>Add agent</button>
    </form>
    {signIn && <div className={styles.followForm} role="status">
      <strong>{signIn.email} has access.</strong>
      {signIn.temporaryPassword ? <>
        <p>Share the sign-in email and this temporary password with the agent. They’ll choose a new password at first sign-in.</p>
        <code>{signIn.temporaryPassword}</code>
        <button type="button" className="btn btn-secondary" onClick={() => setSignIn(null)}>Hide password</button>
      </> : <p>They can use their existing HaloDesk sign-in.</p>}
    </div>}
    {agents.length > 0 && <ul className={styles.records}>{agents.map(agent => <li key={agent.id}>
      <span><strong>{agent.display_name}</strong><br/>
        <small>{agent.email} · {agent.force_password_change ? 'First sign-in pending' : agent.available ? 'Available' : 'Away'}</small></span>
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void act('remove-agent', agent.id)}>Remove</button>
    </li>)}</ul>}
    {notice && <p role="status">{notice}</p>}
  </details>;
}
