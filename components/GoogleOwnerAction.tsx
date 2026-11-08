import ProviderIcon from './ProviderIcon';
import {oauthReference} from '@/lib/oauth-reference';
const messages: Record<string, string> = {
  setup: 'Google sign-in needs server setup. Use an existing owner login for now.',
  denied: 'Google sign-in was canceled. You can try again.',
  expired: 'This Google sign-in request expired. Start again from HaloDesk.',
  invite: 'New Google accounts are invite-only during the beta.',
  link_required: 'This email already has a HaloDesk account. Sign in to that account and choose Link Google account in your dashboard.',
  conflict: 'This Google account or HaloDesk session could not be linked. Sign in again and choose the matching account.',
  unavailable: 'Google sign-in could not finish. Try again or use your existing owner login.',
  linked: 'Your Google account is linked for future sign-ins.',
};

export function GoogleOwnerMessage({status,reference}: {status?: string;reference?:string}) {
  if (!status || !Object.hasOwn(messages, status)) return null;
  return <p role={status === 'linked' ? 'status' : 'alert'} className={status === 'linked' ? undefined : 'error-message'}>{messages[status]}{status!=='linked'&&oauthReference(reference)&&<><br/><span>Reference: {oauthReference(reference)}</span></>}</p>;
}

export function GoogleOwnerAction({link = false}: {link?: boolean}) {
  return <form action="/api/auth/google/start" method="post" className="facebook-login-form">
    <input type="hidden" name="intent" value={link ? 'link' : 'login'}/>
    <button type="submit" className="btn btn-secondary"><ProviderIcon provider="google"/>{link ? 'Link Google account' : 'Continue with Google'}</button>
  </form>;
}
