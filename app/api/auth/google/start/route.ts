import {NextResponse} from 'next/server';
import {getOwner} from '@/lib/owner-auth';
import {boundedRequest, rateLimit, requireSameOrigin, sourceKey, RequestError} from '@/lib/request-security';
import {createGoogleOwnerFlow, GOOGLE_FLOW_COOKIE, googleFlowCookieOptions, googleOwnerConfiguration} from '@/lib/google-owner';
import {noStore} from '@/lib/api-errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const config = googleOwnerConfiguration();
  if (!config) {
    return NextResponse.json({error: 'Google sign-in is unavailable.'}, {status: 503, headers: noStore});
  }
  try {
    // Check the public browser origin, not Netlify/Next's internal request URL.
    if (request.headers.get('origin') !== config.origin) throw new RequestError('Open the configured HaloDesk sign-in page.', 403);
    requireSameOrigin(request);
  } catch {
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
  } catch {
    return NextResponse.redirect(new URL('/owner/login?google=unavailable', config.origin), {status: 303, headers: noStore});
  }
}
