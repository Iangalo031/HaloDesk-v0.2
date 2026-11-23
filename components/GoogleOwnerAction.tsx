'use client';
import {useEffect,useState} from 'react';
import ProviderIcon from './ProviderIcon';
import {oauthReference} from '@/lib/oauth-reference';
const messages: Record<string, string> = {
  setup: 'Google sign-in is being set up. Use your existing owner login, or try again once the HaloDesk team has enabled it.',
  denied: 'Google sign-in was canceled. You can try again.',
  expired: 'This Google sign-in request expired. Start again from HaloDesk.',
  invite: 'New Google accounts are invite-only during the beta.',
  email_required: 'Choose a Google account with a verified email address, then try signing in again.',
  rate_limited: 'There have been too many sign-in attempts. Please wait before trying again.',
  link_required: 'This email already has a HaloDesk account. Sign in, open Account settings, and choose Link Google account.',
  conflict: 'This Google account or HaloDesk session could not be linked. Sign in again and choose the matching account.',
  unavailable: 'Google sign-in could not finish. Try again or use your existing owner login.',
  linked: 'Your Google account is linked for future sign-ins.',
};

export function GoogleOwnerMessage({status,reference}: {status?: string;reference?:string}) {
  if (!status || !Object.hasOwn(messages, status)) return null;
  return <p role={status === 'linked' ? 'status' : 'alert'} className={status === 'linked' ? undefined : 'error-message'}>{messages[status]}{status!=='linked'&&oauthReference(reference)&&<><br/><span>Reference: {oauthReference(reference)}</span></>}</p>;
}

export function GoogleOwnerAction({link = false,primary=false}: {link?: boolean;primary?:boolean}) {
  const [busy,setBusy]=useState(false);
  useEffect(()=>{const restore=()=>setBusy(false);window.addEventListener('pageshow',restore);return ()=>window.removeEventListener('pageshow',restore);},[]);
  return <form action="/api/auth/google/start" method="post" className={'facebook-login-form'+(primary?' google-owner-primary':'')}
    onSubmit={event=>{if(busy){event.preventDefault();return;}setBusy(true);}}>
    <input type="hidden" name="intent" value={link ? 'link' : 'login'}/>
    <button type="submit" className="btn btn-secondary" disabled={busy}><ProviderIcon provider="google"/>{busy?'Opening Google…':link ? 'Link Google account' : 'Continue with Google'}</button>
  </form>;
}
