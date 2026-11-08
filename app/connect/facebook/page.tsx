import Link from 'next/link';
import {getOwner} from '@/lib/owner-auth';
import {facebookReadiness,facebookMessages,facebookSourceHint} from '@/lib/facebook/config';
import {oauthReference} from '@/lib/oauth-reference';
export const dynamic='force-dynamic';
export default async function ConnectFacebookPage({searchParams}:{searchParams:Promise<{error?:string;source?:string;ref?:string}>}){
 const params=await searchParams,owner=await getOwner(),config=facebookReadiness(),source=facebookSourceHint(params.source);
 const message=params.error?facebookMessages[params.error]||facebookMessages.unavailable:'';
 return <main className="login-page"><section className="login-card facebook-connect-card"><Link className="brand center-brand" href="/"><span className="brand-mark">✳</span> HaloDesk <span className="brand-mini">AI</span></Link>
  <div className="eyebrow">FACEBOOK PAGE CONNECTION</div><h1>Your Page.<br/>Your AI receptionist.</h1><p>Sign in with Facebook, choose a Page you manage, and review the business information before using it.</p>
  {source&&<p className="facebook-source-hint">Page link you entered: <span>{source}</span></p>}
  {message&&<p className="error-message" role="alert">{message}{oauthReference(params.ref)&&<><br/><span>Reference: {oauthReference(params.ref)}</span></>}</p>}
  {!config.ready&&!message&&<p className="v4-warning">{facebookMessages.setup}</p>}
  {owner?.force_password_change?<Link className="btn" href="/owner/change-password">Complete owner password setup</Link>:<form action="/api/auth/facebook/start" method="post"><input type="hidden" name="intent" value="pages"/><input type="hidden" name="source" value={source}/><button className="btn" type="submit" disabled={!config.ready}>{owner?'Connect my Facebook Page':'Continue with Facebook'}</button></form>}
  <p className="facebook-privacy-note">Facebook verifies your identity for HaloDesk owner sign-in. If you are new, this creates your owner account. You choose which Page access to allow. HaloDesk receives no Facebook password. Missing business details stay unknown until you review them.</p>
  <Link className="login-back" href="/owner/login">Use an existing HaloDesk owner login</Link><Link className="login-back" href="/?upload=1">Upload business screenshots or files instead</Link><Link className="login-back" href="/">← Back to website</Link>
 </section></main>;
}
