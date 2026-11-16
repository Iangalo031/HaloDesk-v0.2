import {NextResponse} from 'next/server';
import {apiError, noStore} from '@/lib/api-errors';
import {customerLiveChat, customerLiveChatBusiness, saveLiveChatFollowUp} from '@/lib/live-chat';
import {boundedJson, rateLimit, requireSameOrigin, RequestError, sourceKey} from '@/lib/request-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const body = await boundedJson(req, 4_000);
    const action = body.action;
    const {business, session} = await customerLiveChatBusiness(body.slug, body.session_id);
    if (action === 'follow-up') {
      await rateLimit('support-follow-up:' + sourceKey(req), 8);
      return NextResponse.json(await saveLiveChatFollowUp(business.id, session, body), {status: 201, headers: noStore});
    }
    if (action !== 'request' && action !== 'status' && action !== 'cancel') {
      throw new RequestError('Choose a Live Chat action.');
    }
    if (action === 'request' || action === 'cancel') await rateLimit('support-request:' + sourceKey(req), 24, 60);
    if (action === 'status') await rateLimit('support-status:' + sourceKey(req), 90, 60);
    const status = await customerLiveChat(business.id, session, action);
    return NextResponse.json({status}, {headers: noStore});
  } catch (error) {
    return apiError(error);
  }
}
