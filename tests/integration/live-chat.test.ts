import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';

const fixture = vi.hoisted(() => ({sql: null as any, cookie: '', aiCalls: 0}));
vi.mock('@/lib/db', () => ({
  db: () => fixture.sql,
  findBusiness: async (slug: string) => (await fixture.sql`SELECT * FROM businesses WHERE slug = ${slug} AND active`)[0] ?? null,
  getServices: async () => [],
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({get: (name: string) => name === 'halodesk_owner_session' && fixture.cookie ? {value: fixture.cookie} : undefined}),
}));
vi.mock('openai', () => ({default: class {
  responses = {create: async () => {fixture.aiCalls++; throw new Error('The handoff should not call AI.');}};
}}));

import * as customer from '@/app/api/chat/live-chat/route';
import * as operator from '@/app/api/owner/live-chat/route';
import * as followUps from '@/app/api/owner/follow-ups/route';
import * as history from '@/app/api/chat/session/route';
import * as ownerInbox from '@/app/api/owner/inbox/route';
import * as legacy from '@/app/api/owner/conversations/route';
import {POST as chat} from '@/app/api/chat/route';
import {POST as login} from '@/app/api/owner/login/route';
import {makeOwnerToken, ownerBusiness} from '@/lib/owner-auth';
import {isAgentRequest} from '@/lib/live-chat-model';

const site = 'https://halodesk.test', slug = 'support-studio';
let pg: PGlite, business: string, tokens: Record<string, string>;

function post(path: string, data: Record<string, unknown>, origin = site) {
  return new Request(site + path, {
    method: 'POST', headers: {origin, 'Content-Type': 'application/json'}, body: JSON.stringify({slug, ...data}),
  });
}

async function user(account: string) {fixture.cookie = tokens[account];}
const ask = (session: string, action: string, rest: Record<string, unknown> = {}) =>
  customer.POST(post('/api/chat/live-chat', {session_id: session, action, ...rest}));
const desk = (action: string, fields: Record<string, unknown> = {}) =>
  operator.POST(post('/api/owner/live-chat', {action, ...fields}));
const queue = () => operator.GET(new Request(site + '/api/owner/live-chat?slug=' + slug));
const thread = (id: string, requestedSlug = slug) =>
  operator.GET(new Request(site + '/api/owner/live-chat?slug=' + requestedSlug + '&ticket=' + id));

beforeAll(async () => {
  vi.stubEnv('ADMIN_SESSION_SECRET', 'ephemeral-live-chat-test-secret-123456789');
  vi.stubEnv('HALODESK_BASE_URL', site);
  vi.stubEnv('OPENAI_API_KEY', 'unused-test-key');
  pg = new PGlite({extensions: {btree_gist, pgcrypto}});
  for (const version of ['0.3', '0.4', '0.4.2', '0.5', '0.6', '0.7', '0.8.4', '0.9.4', '0.9.5', '0.9.11', '0.9.13', '0.9.14', '0.9.25', '0.9.27', '0.9.28', '0.9.33', '0.9.34', '0.9.35']) {
    if (version === '0.3') await pg.exec(readFileSync('db/schema.sql', 'utf8'));
    await pg.exec(readFileSync(`db/migrate-v${version}.sql`, 'utf8'));
  }
  function query(strings: TemplateStringsArray, ...values: unknown[]) {
    const text = strings.reduce((result, part, i) => result + part + (i < values.length ? '$' + (i + 1) : ''), '');
    return {text, values, then(resolve: any, reject: any) {return pg.query(text, values as any[]).then(result => result.rows).then(resolve, reject);},
      catch(reject: any) {return pg.query(text, values as any[]).then(result => result.rows).catch(reject);}};
  }
  fixture.sql = Object.assign(query, {
    transaction: (queries: {text: string; values: any[]}[]) => pg.transaction(async tx => {
      const results = [];
      for (const query of queries) results.push((await tx.query(query.text, query.values)).rows);
      return results;
    }),
  });
  const sql = fixture.sql;
  [{id: business}] = await sql`INSERT INTO businesses (slug, name) VALUES (${slug}, 'Studio test') RETURNING id`;
  const [other] = await sql`INSERT INTO businesses (slug, name) VALUES ('outside-support', 'Other test') RETURNING id`;
  tokens = {};
  for (const account of ['owner', 'agent-a', 'agent-b', 'outsider']) {
    const [saved] = await sql`INSERT INTO owner_users (email, display_name, force_password_change)
      VALUES (${account + '@example.com'}, ${account}, false) RETURNING *`;
    tokens[account] = await makeOwnerToken(saved);
    if (account === 'owner' || account === 'outsider') {
      await sql`INSERT INTO business_memberships (owner_user_id, business_id)
        VALUES (${saved.id}, ${account === 'owner' ? business : other.id})`;
    } else {
      await sql`INSERT INTO live_chat_agents (business_id, user_id) VALUES (${business}, ${saved.id})`;
    }
  }
});

beforeEach(async () => {
  fixture.cookie = '';
  fixture.aiCalls = 0;
  await pg.exec('TRUNCATE live_chat_requests, live_chat_presence, live_chat_followups, rate_limits');
});
afterAll(async () => {await pg?.close();vi.unstubAllEnvs();});

describe('Live Chat on a real migrated database', () => {
  it('detects explicit requests in the live message flow and leaves offline AI and metering available', async () => {
    const session = randomUUID();
    const reply = await chat(post('/api/chat', {session_id: session, message: 'Gusto ko pong makausap ang totoong agent.'}));
    expect(reply.status).toBe(200);
    expect(await reply.json()).toMatchObject({live_chat_status: 'offline', mode: 'ai', reply: null});
    expect(fixture.aiCalls).toBe(0);
    expect(await fixture.sql`SELECT * FROM daily_usage WHERE business_id = ${business}`).toHaveLength(0);
    await user('owner');
    expect(await (await queue()).json()).toEqual({tickets: []});
    expect(await (await ask(session, 'status')).json()).toEqual({status: 'offline'});
    expect(isAgentRequest("I don't want to speak to a real agent.")).toBe(false);
    expect(isAgentRequest('Are you a real person?')).toBe(false);
  });

  it('offers one agent, re-routes on timeout, prevents takeover by other users, and keeps staff messages on the same thread', async () => {
    const session = randomUUID(), sql = fixture.sql;
    await sql`INSERT INTO messages (business_id, session_id, role, content)
      VALUES (${business}, ${session}, 'user', 'I need help with this order.')`;
    await user('agent-a');
    expect((await desk('heartbeat', {available: true})).status).toBe(200);
    expect(await (await ask(session, 'request')).json()).toEqual({status: 'offered'});
    expect(await (await ask(session, 'request')).json()).toEqual({status: 'offered'});
    const first = await (await desk('heartbeat')).json();
    expect(first.count).toBe(1);
    const [offer] = first.alerts;
    await user('agent-b');
    expect((await thread(offer.id)).status).toBe(404);
    expect((await desk('accept', {ticket: offer.id})).status).toBe(409);
    await sql`UPDATE live_chat_requests SET offer_ends_at = now() - interval '1 second' WHERE id = ${offer.id}`;
    const second = await (await desk('heartbeat', {available: true})).json();
    expect(second.alerts).toMatchObject([{id: offer.id, status: 'offered'}]);
    await user('agent-a');
    expect((await desk('accept', {ticket: offer.id})).status).toBe(409);
    await user('agent-b');
    expect((await desk('accept', {ticket: offer.id})).status).toBe(200);
    expect(await (await ask(session, 'status')).json()).toEqual({status: 'active'});
    const [update] = (await (await desk('heartbeat')).json()).alerts;
    expect(update).toMatchObject({id: offer.id, status: 'active', messageId: expect.any(String)});
    expect((await desk('read', {ticket: offer.id, message_id: update.messageId})).status).toBe(200);
    expect((await (await desk('heartbeat')).json()).count).toBe(0);
    expect(await ownerBusiness(slug)).toBeNull();
    expect((await thread(offer.id, 'outside-support')).status).toBe(403);
    const replyData = {ticket: offer.id, reply_id: randomUUID(), content: 'I can help you with that order.'};
    expect((await desk('reply', replyData)).status).toBe(200);
    expect((await desk('reply', replyData)).status).toBe(200);
    const transcript = await history.GET(new Request(site + '/api/chat/session?slug=' + slug + '&session_id=' + session));
    expect(await transcript.json()).toMatchObject({mode: 'human', messages: [
      {role: 'user', content: 'I need help with this order.'},
      {role: 'staff', content: 'I can help you with that order.'},
    ]});
    await user('owner');
    const aiHistory = await ownerInbox.GET(new Request(site + '/api/owner/inbox?slug=' + slug + '&view=ai'));
    expect((await aiHistory.json()).sessions.some((row: any) => row.session_id === session)).toBe(false);
    expect((await legacy.POST(post('/api/owner/conversations', {session_id: session, action: 'release'}))).status).toBe(409);
    await user('agent-b');
    expect((await desk('close', {ticket: offer.id})).status).toBe(200);
    expect(await (await ask(session, 'status')).json()).toEqual({status: 'closed'});
    expect((await sql`SELECT mode FROM chat_controls WHERE business_id = ${business} AND session_id = ${session}`)[0].mode).toBe('ai');
    await sql`INSERT INTO messages (business_id, session_id, role, content)
      VALUES (${business}, ${session}, 'user', 'This message is for the AI after the handoff.')`;
    expect((await (await thread(offer.id)).json()).messages.map((message: {content: string}) => message.content)).toEqual([
      'I need help with this order.', 'I can help you with that order.',
    ]);
    await user('owner');
    expect((await (await thread(offer.id)).json()).messages).toHaveLength(3);
  });

  it('queues a second request while the only agent is busy and frees the seat when the customer cancels', async () => {
    const requests = [randomUUID(), randomUUID()];
    await user('agent-a');
    await desk('heartbeat', {available: true});
    const states = await Promise.all(requests.map(async session => (await (await ask(session, 'request')).json()).status));
    expect(states.sort()).toEqual(['offered', 'waiting']);
    const only = (await (await queue()).json()).tickets;
    expect(only).toHaveLength(1);
    expect(await (await ask(only[0].session_id, 'cancel')).json()).toEqual({status: 'closed'});
    const replacement = (await (await queue()).json()).tickets;
    expect(replacement).toHaveLength(1);
    expect(replacement[0].id).not.toBe(only[0].id);
    expect(replacement[0].status).toBe('offered');
  });

  it('restores AI when the agent disconnects and saves an explicit, retryable follow-up without sending anything', async () => {
    const session = randomUUID(), id = randomUUID();
    await user('agent-a');
    await desk('heartbeat', {available: true});
    await ask(session, 'request');
    const [ticket] = (await (await queue()).json()).tickets;
    expect((await desk('accept', {ticket: ticket.id})).status).toBe(200);
    await fixture.sql`UPDATE live_chat_presence SET seen_at = now() - interval '2 minutes' WHERE business_id = ${business}`;
    expect(await (await ask(session, 'status')).json()).toEqual({status: 'offline'});
    expect((await fixture.sql`SELECT mode FROM chat_controls WHERE business_id = ${business} AND session_id = ${session}`)[0].mode).toBe('ai');
    const request = {id, kind: 'callback', details: 'Please contact me about my order.', contact: 'visitor@example.com'};
    expect((await ask(session, 'follow-up', request)).status).toBe(400);
    expect((await ask(session, 'follow-up', {...request, consent: true})).status).toBe(201);
    expect((await ask(session, 'follow-up', {...request, consent: true})).status).toBe(201);
    await user('owner');
    const url = site + '/api/owner/follow-ups?slug=' + slug;
    expect((await (await followUps.GET(new Request(url))).json()).followUps).toMatchObject([{
      id, kind: 'callback', status: 'new', contact: 'visitor@example.com', has_transcript: false,
    }]);
    expect((await followUps.POST(post('/api/owner/follow-ups', {action: 'update', id, status: 'contacted'}))).status).toBe(200);
    await user('outsider');
    expect((await followUps.GET(new Request(url))).status).toBe(403);
    expect((await operator.GET(new Request(site + '/api/owner/live-chat?slug=' + slug))).status).toBe(403);
  });

  it('grants a dedicated agent account with a temporary sign-in and rejects agent-side access grants', async () => {
    await user('agent-a');
    expect((await desk('add-agent', {name: 'New Agent', email: 'new-agent@example.com'})).status).toBe(403);
    await user('owner');
    const created = await desk('add-agent', {name: 'New Agent', email: 'new-agent@example.com'});
    expect(created.status).toBe(201);
    const credentials = await created.json();
    const signedIn = await login(post('/api/owner/login', {email: credentials.email, password: credentials.temporaryPassword}));
    expect(await signedIn.json()).toEqual({ok: true, changePassword: true});
    const [member] = await fixture.sql`SELECT a.user_id FROM live_chat_agents a JOIN owner_users u ON a.user_id = u.id
      WHERE a.business_id = ${business} AND u.email = ${credentials.email}`;
    expect((await desk('remove-agent', {user_id: member.user_id})).status).toBe(200);
    expect((await fixture.sql`SELECT active FROM live_chat_agents WHERE user_id = ${member.user_id}`)[0].active).toBe(false);
  });
});
