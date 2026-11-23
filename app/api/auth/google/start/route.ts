import {NextResponse} from 'next/server';
import {getOwner} from '@/lib/owner-auth';
import {boundedRequest, rateLimit, requireSameOrigin, sourceKey, RequestError,RateLimitError} from '@/lib/request-security';
import {createGoogleOwnerFlow, GOOGLE_FLOW_COOKIE, googleFlowCookieOptions, googleOwnerConfiguration} from '@/lib/google-owner';
import {noStore} from '@/lib/api-errors';
import {googleOwnerReadiness} from '@/lib/google-config';
import {reportOAuthFailure} from '@/lib/oauth-diagnostics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const config = googleOwnerConfiguration();
  if (!config) {
    const origin=googleOwnerReadiness().origin;
    if(origin&&request.headers.get('accept')?.includes('text/html'))return NextResponse.redirect(new URL('/owner/login?google=setup',origin),{status:303,headers:noStore});
    return NextResponse.json({error: 'Google sign-in is unavailable.'}, {status: 503, headers: noStore});
  }
  try {
    // Check the public browser origin, not Netlify/Next's internal request URL.
    if (request.headers.get('origin') !== config.origin) throw new RequestError('Open the configured HaloDesk sign-in page.', 403);
    requireSameOrigin(request);
  } catch {
    if(request.headers.get('accept')?.includes('text/html')){
      return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Continue to HaloDesk</title><h1>Open HaloDesk to sign in</h1><p>Start from your HaloDesk sign-in page to continue securely.</p><a href="${config.origin}/owner/login">Open HaloDesk sign-in</a></html>`,{
        status:403,headers:{...noStore,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"},
      });
    }
    return NextResponse.json({error: 'Open '+config.origin+'/owner/login to sign in.', signInUrl: config.origin+'/owner/login'}, {status: 403, headers: noStore});
  }
  try {
    const form = await (await boundedRequest(request, 8000)).formData();
    const intent = form.get('intent');
    const owner = await getOwner();
    if(intent==='login'&&owner)return NextResponse.redirect(new URL(owner.force_password_change?'/owner/change-password':'/owner',config.origin),{status:303,headers:noStore});
    if ((intent !== 'link' && intent !== 'login') ||
        (intent === 'link' && (!owner || owner.force_password_change))) {
      throw new RequestError('Start from the appropriate owner screen.', 400);
    }
    await rateLimit('google-start:' + sourceKey(request), 20);
    await rateLimit('google-start-global', 200);
    const flow = await createGoogleOwnerFlow(config, owner);
    const response = NextResponse.redirect(flow.url, {status: 303, headers: {...noStore, 'Referrer-Policy': 'no-referrer'}});
    response.cookies.set(GOOGLE_FLOW_COOKIE, flow.browser, googleFlowCookieOptions);
    return response;
  } catch(error) {
    const status=error instanceof RateLimitError?'rate_limited':'unavailable';
    const reference=status==='unavailable'?reportOAuthFailure('google','state',error):'';
    return NextResponse.redirect(new URL('/owner/login?google='+status+(reference?'&ref='+reference:''), config.origin), {status: 303, headers: noStore});
  }
}
