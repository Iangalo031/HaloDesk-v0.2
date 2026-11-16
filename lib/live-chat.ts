import {randomBytes} from 'node:crypto';
import {db, findBusiness, type Business} from './db';
import {getOwner, hashPassword, normalizeEmail, type OwnerUser} from './owner-auth';
import {RequestError} from './request-security';
import {followUpKinds, supportId, type FollowUpKind, type FollowUpStatus, type LiveChatOverview, type LiveChatStatus} from './live-chat-model';

export type LiveChatAccess = {business: Business; user: OwnerUser; role: 'owner' | 'agent'};

export async function liveChatAccess(slug: string, user?: OwnerUser | null): Promise<LiveChatAccess | null> {
  const account = user === undefined ? await getOwner() : user;
  if (!account || account.force_password_change || !/^[a-z0-9-]{1,65}$/.test(slug)) return null;
  const [row] = await db()`
    SELECT b.*, o.role AS operator_role
    FROM businesses b JOIN live_chat_operators o ON o.business_id = b.id
    WHERE b.slug = ${slug} AND b.active AND o.user_id = ${account.id}
  `;
  return row ? {business: row as Business, user: account, role: row.operator_role === 'owner' ? 'owner' : 'agent'} : null;
}

export async function customerLiveChatBusiness(slug: unknown, session: unknown) {
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,65}$/.test(slug) ||
      typeof session !== 'string' || !supportId.test(session)) {
    throw new RequestError('Open the business chat to make this request.');
  }
  const business = await findBusiness(slug);
  if (!business) throw new RequestError('Business unavailable.', 404);
  const external = await db()`
    SELECT 1 FROM channel_conversations WHERE business_id = ${business.id} AND session_id = ${session}
    UNION ALL
    SELECT 1 FROM messages WHERE business_id = ${business.id} AND session_id = ${session} AND channel_event_id IS NOT NULL
    LIMIT 1
  `;
  if (external.length) throw new RequestError('Continue on the channel where you started this chat.', 403);
  return {business, session};
}

export async function customerLiveChat(businessId: string, session: string, action: 'request' | 'status' | 'cancel') {
  const [row] = await db()`SELECT halodesk_live_chat_customer(${businessId}::uuid, ${session}::uuid, ${action}) AS status`;
  return row.status as LiveChatStatus;
}

export async function recordPresence(access: LiveChatAccess, available: boolean | null): Promise<LiveChatOverview> {
  const sql = db(), business = access.business.id, user = access.user.id;
  // An ordinary heartbeat refreshes an existing choice. Opening a page starts away.
  const [[presence], , alerts] = await sql.transaction([
    sql`INSERT INTO live_chat_presence (business_id, user_id, available)
      VALUES (${business}, ${user}, COALESCE(${available}::boolean, false))
      ON CONFLICT (business_id, user_id) DO UPDATE
        SET seen_at = now(), available = COALESCE(${available}::boolean, live_chat_presence.available)
      RETURNING available`,
    sql`SELECT halodesk_route_live_chats(${business}::uuid)`,
    sql`SELECT r.id, r.status, unread.id AS message_id, count(*) OVER()::int AS total
      FROM live_chat_requests r
      LEFT JOIN LATERAL (
        SELECT m.id FROM messages m
        WHERE r.status = 'active' AND r.agent_id = ${user} AND m.business_id = r.business_id
          AND m.session_id = r.session_id AND m.role = 'user'
          AND m.id > r.last_read_message_id
        ORDER BY m.id DESC LIMIT 1
      ) unread ON true
      WHERE r.business_id = ${business} AND (
        (r.status = 'offered' AND r.agent_id = ${user}) OR (r.status = 'waiting' AND ${access.role === 'owner'})
        OR unread.id IS NOT NULL
      )
      ORDER BY (r.status = 'offered') DESC, r.created_at LIMIT 8`,
  ]);
  return {
    available: presence.available === true,
    count: Number(alerts[0]?.total ?? 0),
    alerts: alerts.map(row => ({id: String(row.id), status: row.status as LiveChatStatus, ...(row.message_id ? {messageId: String(row.message_id)} : {})})),
  };
}

export async function listLiveChats(access: LiveChatAccess) {
  return db()`
    SELECT r.id, r.session_id, r.status, r.agent_id = ${access.user.id}::uuid AS mine,
      u.display_name AS agent_name, r.created_at, channel.provider AS channel
    FROM live_chat_requests r LEFT JOIN owner_users u ON u.id = r.agent_id
    LEFT JOIN channel_conversations v USING (business_id, session_id)
    LEFT JOIN business_channels channel ON channel.id=v.channel_id AND channel.business_id=v.business_id
    WHERE r.business_id = ${access.business.id}
      AND (r.agent_id = ${access.user.id} OR ${access.role === 'owner'})
      AND (r.status IN ('waiting', 'offered', 'active') OR (r.status = 'closed' AND r.agent_id IS NOT NULL)
        OR (${access.role === 'owner'} AND channel.provider IS NOT NULL AND r.status IN ('offline','timed_out')))
    ORDER BY CASE r.status WHEN 'offered' THEN 0 WHEN 'waiting' THEN 1 WHEN 'active' THEN 2 ELSE 3 END,
      r.created_at DESC LIMIT 60
  `;
}

export async function liveChatThread(access: LiveChatAccess, id: string) {
  if (!supportId.test(id)) throw new RequestError('Invalid Live Chat request.');
  const sql = db();
  const [ticket] = await sql`
    SELECT r.id, r.session_id, r.status, r.agent_id = ${access.user.id}::uuid AS mine,
      u.display_name AS agent_name, r.created_at, channel.provider AS channel
    FROM live_chat_requests r LEFT JOIN owner_users u ON u.id = r.agent_id
    LEFT JOIN channel_conversations v USING (business_id, session_id)
    LEFT JOIN business_channels channel ON channel.id=v.channel_id AND channel.business_id=v.business_id
    WHERE r.business_id = ${access.business.id} AND r.id = ${id} AND (
      ${access.role === 'owner'} OR (r.agent_id = ${access.user.id} AND r.status IN ('offered', 'active', 'closed'))
    )
  `;
  if (!ticket) throw new RequestError('This Live Chat request is unavailable.', 404);
  return ticket;
}

export async function assignLiveChatAgent(access: LiveChatAccess, nameInput: unknown, emailInput: unknown) {
  if (access.role !== 'owner') throw new RequestError('Only the business owner can add agents.', 403);
  const name = typeof nameInput === 'string' ? nameInput.trim() : '';
  const email = normalizeEmail(emailInput);
  if (!email || name.length < 2 || name.length > 90) throw new RequestError('Enter a name and a valid email.');
  const temporaryPassword = randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(temporaryPassword);
  const [agent] = await db()`
    WITH created AS (
      INSERT INTO owner_users (email, display_name, password_hash, force_password_change)
      VALUES (${email}, ${name}, ${passwordHash}, true)
      ON CONFLICT (email) DO NOTHING RETURNING id
    ), account AS (
      SELECT id, true AS created FROM created
      UNION ALL
      SELECT id, false AS created FROM owner_users WHERE email = ${email} AND active
    ), granted AS (
      INSERT INTO live_chat_agents (business_id, user_id)
      SELECT ${access.business.id}::uuid, id FROM account
      WHERE NOT EXISTS (
        SELECT 1 FROM business_memberships m WHERE m.business_id = ${access.business.id}
          AND m.owner_user_id = account.id AND m.role = 'owner' AND m.active
      )
      ON CONFLICT (business_id, user_id) DO UPDATE SET active = true RETURNING user_id
    )
    SELECT account.created FROM account JOIN granted ON granted.user_id = account.id
  `;
  if (!agent) throw new RequestError('This account cannot be added as an agent. Check the email or its existing access.', 409);
  return {email, ...(agent.created ? {temporaryPassword} : {})};
}

export async function listLiveChatAgents(access: LiveChatAccess) {
  if (access.role !== 'owner') return [];
  return db()`SELECT u.id, u.email, u.display_name, u.force_password_change,
    COALESCE(p.available AND p.seen_at > now() - interval '60 seconds', false) AS available
    FROM live_chat_agents a JOIN owner_users u ON u.id = a.user_id
    LEFT JOIN live_chat_presence p ON p.business_id = a.business_id AND p.user_id = a.user_id
    WHERE a.business_id = ${access.business.id} AND a.active AND u.active ORDER BY u.display_name LIMIT 100`;
}

export async function removeLiveChatAgent(access: LiveChatAccess, user: string) {
  if (access.role !== 'owner') throw new RequestError('Only the business owner can remove agents.', 403);
  if (!supportId.test(user)) throw new RequestError('Invalid agent.');
  const sql = db();
  await sql.transaction([
    sql`UPDATE live_chat_agents SET active = false WHERE business_id = ${access.business.id} AND user_id = ${user}`,
    sql`DELETE FROM live_chat_presence WHERE business_id = ${access.business.id} AND user_id = ${user}`,
    sql`SELECT halodesk_route_live_chats(${access.business.id}::uuid)`,
  ]);
}

function followUpContact(input: unknown) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  const phone = value.replace(/[ ().-]/g, '');
  return value.length <= 160 && (normalizeEmail(value) || /^\+?\d{7,15}$/.test(phone)) ? value : null;
}

export async function saveLiveChatFollowUp(business: string, session: string, body: Record<string, unknown>, fromStaff = false) {
  const id = typeof body.id === 'string' && supportId.test(body.id) ? body.id : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  const kind = body.kind as FollowUpKind;
  const contact = followUpContact(body.contact);
  if (!id || !followUpKinds.includes(kind) || !details || details.length > 600) {
    throw new RequestError('Choose a request type and add a short description.');
  }
  if (!fromStaff && (!contact || body.consent !== true)) {
    throw new RequestError('Enter an email or phone number and agree to a reply about this request.');
  }
  if (fromStaff && typeof body.contact === 'string' && body.contact.trim() && !contact) {
    throw new RequestError('Use a valid email or phone number.');
  }
  const sql = db();
  await sql`INSERT INTO live_chat_followups (business_id, id, session_id, kind, details, contact)
    VALUES (${business}, ${id}, ${session}, ${kind}, ${details}, ${contact})
    ON CONFLICT (business_id, id) DO NOTHING`;
  const [saved] = await sql`SELECT id FROM live_chat_followups
    WHERE business_id = ${business} AND id = ${id} AND session_id = ${session}`;
  if (!saved) throw new RequestError('Please reopen the follow-up form and try again.', 409);
  return {id: String(saved.id)};
}

export async function updateFollowUp(business: string, id: string, status: FollowUpStatus) {
  const [row] = await db()`UPDATE live_chat_followups SET status = ${status}
    WHERE business_id = ${business} AND id = ${id} RETURNING id`;
  if (!row) throw new RequestError('Follow-up request unavailable.', 404);
}
