import {randomBytes} from 'node:crypto';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {noStore} from '@/lib/api-errors';
import {consumeGoogleOwnerFlow, GOOGLE_FLOW_COOKIE, googleFlowCookieOptions, googleOwnerConfiguration, resolveGoogleOwner, verifyGoogleOwner} from '@/lib/google-owner';
import {getOwner, makeOwnerToken, OWNER_COOKIE, ownerCookieOptions} from '@/lib/owner-auth';
import {boundedRequest, requireSameOrigin, RequestError} from '@/lib/request-security';
import {reportOAuthFailure,type OAuthStage} from '@/lib/oauth-diagnostics';
import {googleOwnerReadiness} from '@/lib/google-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const privateHeaders = {...noStore, 'Referrer-Policy': 'same-origin'};
const callbackPath = '/api/auth/google/callback';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const config = googleOwnerConfiguration();
  if (!config) {
    const origin=googleOwnerReadiness().origin;
    if(origin)return NextResponse.redirect(new URL('/owner/login?google=setup',origin),{status:303,headers:{...privateHeaders,'Referrer-Policy':'no-referrer'}});
    return NextResponse.json({error: 'Google sign-in is unavailable.'}, {status: 503, headers: privateHeaders});
  }
  if (url.search.length > 6000) {
    return NextResponse.redirect(new URL('/owner/login?google=expired', config.origin), {status: 303, headers: privateHeaders});
  }

  // The adapter may rewrite request.url to an internal origin. Authenticate on
  // the canonical-origin POST below, with the browser cookie, one-use state,
  // PKCE and verified ID token. The provider redirect URI stays fixed.
  // The Google redirect omits the Strict owner cookie. Complete on a same-origin
  // POST so account linking also verifies the initiating session is signed in.
  const nonce = randomBytes(18).toString('base64');
  const callback = Buffer.from(url.search).toString('base64url');
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HaloDesk owner sign-in</title></head><body><form action="${callbackPath}" method="post"><input type="hidden" name="callback" value="${callback}"><button>Continue to HaloDesk</button></form><script nonce="${nonce}">history.replaceState(null,'',${JSON.stringify(callbackPath)});document.forms[0].submit();</script></body></html>`, {
    headers: {...privateHeaders, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`},
  });
}

export async function POST(request: Request) {
  const config = googleOwnerConfiguration();
  if (!config) {
    return NextResponse.json({error: 'Google sign-in is unavailable.'}, {status: 503, headers: privateHeaders});
  }
  try {
    if (request.headers.get('origin') !== config.origin) throw new RequestError('Use the configured HaloDesk sign-in page.', 403);
    requireSameOrigin(request);
  } catch {
    return NextResponse.json({error: 'Use the HaloDesk sign-in page.'}, {status: 403, headers: privateHeaders});
  }

  let link = false;
  let stage:OAuthStage='state';
  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, config!.origin), {status: 303, headers: privateHeaders});
    response.cookies.set(GOOGLE_FLOW_COOKIE, '', {...googleFlowCookieOptions, maxAge: 0});
    return response;
  }
  function failure(code: string,reference='') {
    return finish((link ? '/owner' : '/owner/login') + '?google=' + code+(reference?'&ref='+reference:''));
  }
  try {
    const form = await (await boundedRequest(request, 8200)).formData();
    const callback = form.get('callback');
    if (typeof callback !== 'string' || !/^[A-Za-z0-9_-]{1,8000}$/.test(callback)) return failure('expired');
    const params = new URLSearchParams(Buffer.from(callback, 'base64url').toString('utf8'));
    const browser = (await cookies()).get(GOOGLE_FLOW_COOKIE)?.value || '';
    const flow = await consumeGoogleOwnerFlow(params.get('state') || '', browser);
    if (!flow) return failure('expired');
    link = !!flow.owner_user_id;
    const current = await getOwner();
    if (link ? (!current || current.id !== flow.owner_user_id || current.token_version !== flow.owner_token_version || current.force_password_change) : current) {
      return failure('conflict');
    }
    if (params.has('error')) return failure('denied');
    const code = params.get('code');
    if (!code || code.length > 4096) return failure('expired');

    stage='google_verification';const profile = await verifyGoogleOwner(config, code, flow);
    stage='account';
    const {owner,created} = await resolveGoogleOwner(profile, flow);
    const response = finish(owner.force_password_change ? '/owner/change-password' : link ? '/owner?google=linked' : created ? '/owner/setup' : '/owner');
    stage='session';if (!link) response.cookies.set(OWNER_COOKIE, await makeOwnerToken(owner), ownerCookieOptions);
    return response;
  } catch (error) {
    const code = error instanceof RequestError ? error.code : '';
    const status=code === 'GOOGLE_INVITE' ? 'invite' : code === 'GOOGLE_EMAIL_REQUIRED' ? 'email_required' : code === 'GOOGLE_LINK_REQUIRED' ? 'link_required' : code === 'GOOGLE_CONFLICT' ? 'conflict' : 'unavailable';
    return failure(status,status==='unavailable'?reportOAuthFailure('google',stage,error):'');
  }
}
