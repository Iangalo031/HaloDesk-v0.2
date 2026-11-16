'use client';

import Link from 'next/link';
import {createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode} from 'react';
import type {LiveChatAlert, LiveChatOverview} from '@/lib/live-chat-model';
import styles from './live-chat.module.css';

const alertKey = (alert: LiveChatAlert) => [alert.id, alert.status, alert.messageId].join(':');
const LiveChatContext = createContext<{
  overview: LiveChatOverview | null;
  refresh: (available?: boolean) => Promise<void>;
} | null>(null);

export function useLiveChatOverview() {
  return useContext(LiveChatContext);
}

export default function LiveChatProvider({slug, children}: {slug: string; children: ReactNode}) {
  const [overview, setOverview] = useState<LiveChatOverview | null>(null);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<LiveChatAlert | null>(null);
  const seen = useRef(new Set<string>());
  const heartbeatInProgress = useRef(false);
  const latestUpdate = useRef(0);
  const base = `/owner/${slug}/live-chat`;

  const refresh = useCallback(async (available?: boolean) => {
    if (available === undefined && heartbeatInProgress.current) return;
    heartbeatInProgress.current = true;
    const revision = ++latestUpdate.current;
    try {
      const response = await fetch('/api/owner/live-chat', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug, action: 'heartbeat', available}),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 403 && revision === latestUpdate.current) setOverview(null);
        throw new Error(data.error || 'Unable to check Live Chat availability.');
      }
      if (revision !== latestUpdate.current) return;
      const result = data as LiveChatOverview;
      const incoming = result.alerts.find(alert => !seen.current.has(alertKey(alert)));
      seen.current = new Set(result.alerts.map(alertKey));
      setOverview(result);
      setToast(previous => incoming ?? (previous && result.alerts.some(alert => alert.id === previous.id) ? previous : null));
    } finally {
      if (revision === latestUpdate.current) heartbeatInProgress.current = false;
    }
  }, [slug]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void refresh().catch(() => {});
    };
    check();
    const timer = window.setInterval(check, 8000);
    document.addEventListener('visibilitychange', check);
    return () => {
      latestUpdate.current++;
      heartbeatInProgress.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh]);

  return <LiveChatContext.Provider value={{overview, refresh}}>
    {children}
    {overview && <div className={styles.bell}>
      <button type="button" className={styles.bellButton} aria-expanded={open} onClick={() => {setOpen(value => !value);setToast(null);}}>
        Live Chat alerts
        {overview.count > 0 && <span aria-label={`${overview.count} pending requests`}>{overview.count}</span>}
      </button>
      {open && <div className={styles.alertList}>
        {overview.alerts.length ? overview.alerts.map(alert =>
          <Link key={alert.id} href={base + '?ticket=' + alert.id} onClick={() => setOpen(false)}>
            {alert.status === 'offered' ? 'Chat offered to you' : alert.messageId ? 'New customer message' : 'Customer is waiting'}
          </Link>) : <small>No pending Live Chat requests.</small>}
        <Link className="table-link" href={base} onClick={() => setOpen(false)}>Open Live Chat →</Link>
      </div>}
      {toast && !open && <div className={styles.toast} role="status">
        <div><strong>{toast.status === 'offered' ? 'Live Chat request for you' : toast.messageId ? 'New Live Chat message' : 'Live Chat customer waiting'}</strong><br/>
          <Link className="table-link" href={base + '?ticket=' + toast.id} onClick={() => setToast(null)}>Open request →</Link>
        </div>
        <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button>
      </div>}
    </div>}
  </LiveChatContext.Provider>;
}
