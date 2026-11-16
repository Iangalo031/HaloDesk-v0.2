import {NextResponse} from 'next/server';
import {apiError, noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {liveChatAccess, saveLiveChatFollowUp, updateFollowUp} from '@/lib/live-chat';
import {followUpStatuses, supportId, type FollowUpStatus} from '@/lib/live-chat-model';
import {boundedJson, requireSameOrigin, RequestError} from '@/lib/request-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const access = await liveChatAccess(new URL(req.url).searchParams.get('slug') ?? '');
    if (!access) throw new RequestError('Follow-up access required.', 403);
    const rows = await db()`
      SELECT f.id, f.session_id, f.kind, f.details, f.contact, f.status, f.created_at,
        EXISTS(SELECT 1 FROM messages m WHERE m.business_id = f.business_id AND m.session_id = f.session_id) AS has_transcript
      FROM live_chat_followups f WHERE f.business_id = ${access.business.id}
      ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 ELSE 2 END, created_at DESC LIMIT 100
    `;
    return NextResponse.json({followUps: rows}, {headers: noStore});
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const body = await boundedJson(req, 4_000);
    const access = await liveChatAccess(String(body.slug ?? ''));
    if (!access) throw new RequestError('Follow-up access required.', 403);
    const business = access.business.id;
    if (body.action === 'create') {
      const session = String(body.session_id ?? '');
      if (!supportId.test(session)) throw new RequestError('Choose a valid conversation.');
      const [allowed] = await db()`
        SELECT EXISTS (SELECT 1 FROM live_chat_requests
          WHERE business_id = ${business} AND session_id = ${session}
            AND (${access.role === 'owner'} OR (agent_id = ${access.user.id} AND status IN ('active', 'closed'))))
          OR (${access.role === 'owner'} AND EXISTS (SELECT 1 FROM messages
          WHERE business_id = ${business} AND session_id = ${session})) AS allowed
      `;
      if (!allowed.allowed) throw new RequestError('Choose a conversation your account can access.', 403);
      return NextResponse.json(await saveLiveChatFollowUp(business, session, body, true), {status: 201, headers: noStore});
    }
    const id = String(body.id ?? ''), status = body.status as FollowUpStatus;
    if (body.action !== 'update' || !supportId.test(id) || !followUpStatuses.includes(status)) {
      throw new RequestError('Choose a valid follow-up status.');
    }
    await updateFollowUp(business, id, status);
    return NextResponse.json({ok: true}, {headers: noStore});
  } catch (error) {
    return apiError(error);
  }
}
