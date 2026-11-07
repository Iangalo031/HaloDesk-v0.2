import {NextResponse} from 'next/server';
import {getOwner} from '@/lib/owner-auth';
import {boundedRequest, rateLimit, requireSameOrigin, sourceKey, RequestError} from '@/lib/request-security';
import {createGoogleOwnerFlow, GOOGLE_FLOW_COOKIE, googleFlowCookieOptions, googleOwnerConfiguration} from '@/lib/google-owner';
import {noStore} from '@/lib/api-errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
  } catch {
    return NextResponse.json({error: 'Use the HaloDesk sign-in page.'}, {status: 403, headers: noStore});
  }
  const config = googleOwnerConfiguration();
  if (!config || new URL(request.url).origin !== config.origin) {
    return NextResponse.redirect(new URL('/owner/login?google=setup', request.url), {status: 303, headers: noStore});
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
