'use client';
import { useState, type FormEvent } from 'react';

export default function AdminLogin({ serverError }: { serverError?: string }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({ password }),
      });
      const data: { error?: string; ok?: boolean } | null = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Login request failed (HTTP ${res.status}). Check the terminal.`);
      }
      // Hard navigation ensures the next server-rendered dashboard request
      // carries the Set-Cookie value. Avoid push+refresh navigation race.
      window.location.assign('/dashboard');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('Login request timed out. Check the running Next.js terminal and Neon connection.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }

  return <form className="login-card" method="post" action="/api/admin/login" onSubmit={login}>
    <a href="/" className="brand center-brand"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></a>
    <div className="eyebrow">ADMIN ACCESS</div>
    <h1>Welcome back.</h1>
    <p>Enter the platform admin password from your local .env.local file.</p>
    <label htmlFor="password">Admin password</label>
    <input id="password" name="password" type="password" autoComplete="current-password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} placeholder="Your admin password" disabled={busy} />
    <button className="btn" type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in to dashboard →'}</button>
    {(error || serverError) && <p className="error-message" role="alert">{error || serverError}</p>}
    <a href="/" className="login-back">← Back to home</a>
  </form>;
}
