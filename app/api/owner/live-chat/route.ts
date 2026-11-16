import {NextResponse} from 'next/server';
import {apiError, noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {conversationRevision} from '@/lib/conversation-revision';
import {channelReadiness} from '@/lib/channels';
import {dispatchChannelWorker} from '@/lib/channel-worker';
import {messageWithMedia} from '@/lib/product-media';
import {assignLiveChatAgent, listLiveChatAgents, listLiveChats, liveChatAccess, liveChatThread, recordPresence, removeLiveChatAgent} from '@/lib/live-chat';
import {supportId} from '@/lib/live-chat-model';
import {boundedJson, rateLimit, requireSameOrigin, RequestError} from '@/lib/request-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const access = await liveChatAccess(params.get('slug') ?? '');
    if (!access) throw new RequestError('Live Chat access required.', 403);
    const id = params.get('ticket');
    if (id) {
      const ticket = await liveChatThread(access, id);
      const revision = access.role === 'agent' && ticket.status === 'closed'
        ? 'closed'
        : (await conversationRevision(access.business.id, ticket.session_id)).revision;
      if (revision === params.get('revision')) return NextResponse.json({ticket, revision, unchanged: true}, {headers: noStore});
      const messages = await db()`
        SELECT recent.*, o.status AS delivery_status, o.error AS delivery_error FROM (
          SELECT m.id, m.role, m.content FROM messages m JOIN live_chat_requests r USING (business_id, session_id)
          WHERE r.business_id = ${access.business.id} AND r.id = ${id}
            AND (${access.role === 'owner'} OR (r.agent_id = ${access.user.id}
              AND (r.status <> 'closed' OR m.id <= r.closed_through_message_id)))
          ORDER BY id DESC LIMIT 100
        ) recent LEFT JOIN channel_outgoing o ON o.message_id=recent.id AND o.business_id=${access.business.id} ORDER BY recent.id
      `;
      return NextResponse.json({
        ticket, revision,
        messages: messages.map(row => messageWithMedia({id: row.id, role: row.role, content: row.content,
          delivery_status: row.delivery_status, delivery_error: row.delivery_error})),
      }, {headers: noStore});
    }
    if (params.get('team') === '1') {
      return NextResponse.json({agents: await listLiveChatAgents(access)}, {headers: noStore});
    }
    return NextResponse.json({tickets: await listLiveChats(access)}, {headers: noStore});
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const body = await boundedJson(req, 8_000);
    const access = await liveChatAccess(String(body.slug ?? ''));
    if (!access) throw new RequestError('Live Chat access required.', 403);
    const {action} = body;
    if (action === 'heartbeat') {
      const available = typeof body.available === 'boolean' ? body.available : null;
      return NextResponse.json(await recordPresence(access, available), {headers: noStore});
    }
    if (action === 'add-agent') {
      if (access.role !== 'owner') throw new RequestError('Only the business owner can add agents.', 403);
      await rateLimit('chat-agent-create:' + access.user.id, 12, 3600);
      return NextResponse.json(await assignLiveChatAgent(access, body.name, body.email), {status: 201, headers: noStore});
    }
    if (action === 'remove-agent') {
      await removeLiveChatAgent(access, String(body.user_id ?? ''));
      return NextResponse.json({ok: true}, {headers: noStore});
    }
    const ticket = String(body.ticket ?? '');
    if (action === 'read') {
      const id = typeof body.message_id === 'string' ? body.message_id : '';
      if (!supportId.test(ticket) || !/^\d{1,18}$/.test(id)) throw new RequestError('Invalid message.');
      await db()`UPDATE live_chat_requests r
        SET last_read_message_id = GREATEST(r.last_read_message_id, m.id)
        FROM messages m
        WHERE r.business_id = ${access.business.id} AND r.id = ${ticket}
          AND r.status = 'active' AND r.agent_id = ${access.user.id}
          AND m.business_id = r.business_id AND m.session_id = r.session_id AND m.id = ${id}::bigint`;
      return NextResponse.json({ok: true}, {headers: noStore});
    }
    if (!supportId.test(ticket) || !['accept', 'decline', 'reply', 'close'].includes(action)) {
      throw new RequestError('Choose a valid request and action.');
    }
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const reply = typeof body.reply_id === 'string' && supportId.test(body.reply_id) ? body.reply_id : null;
    if (action === 'reply' && (!reply || !content || content.length > 1600)) {
      throw new RequestError('Enter a message of up to 1,600 characters.');
    }
    if (action === 'reply') {
      const [result] = await db()`SELECT halodesk_live_chat_send(${access.business.id}::uuid,${ticket}::uuid,
        ${access.user.id}::uuid,${content},${reply}::uuid,${channelReadiness().configured}) AS delivery`;
      if (result.delivery === 'channel_unavailable') throw new RequestError('The channel is disconnected or its reply window expired.',409);
      if (result.delivery === 'too_long') throw new RequestError('Instagram replies support up to 1,000 characters.');
      if (result.delivery === 'denied') throw new RequestError('This request changed or belongs to another agent. Check your queue.',409);
      if (result.delivery === 'queued') await dispatchChannelWorker();
      return NextResponse.json({ok:true,...(result.delivery==='queued'?{delivery:'queued'}:{})},{headers:noStore});
    }
    const [result] = await db()`
      SELECT halodesk_live_chat_action(${access.business.id}::uuid, ${ticket}::uuid,
        ${access.user.id}::uuid, ${action}, ${content}, ${reply}::uuid) AS ok
    `;
    if (!result.ok) throw new RequestError('This request changed or belongs to another agent. Check your queue.', 409);
    return NextResponse.json({ok: true}, {headers: noStore});
  } catch (error) {
    return apiError(error);
  }
}
