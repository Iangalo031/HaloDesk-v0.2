import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {createRemoteJWKSet, jwtVerify} from 'jose';
import {normalizeEmail} from './credentials';
import {db} from './db';
import type {OwnerUser} from './owner-auth';
import {ownerBetaEligible} from './owner-beta';
import {publicSignupEnabled} from './owner-onboarding';
import {hashToken, RequestError} from './request-security';
import {OAuthDiagnosticError} from './oauth-diagnostics';

export const GOOGLE_FLOW_COOKIE = 'halodesk_google_flow';
export const googleFlowCookieOptions = {
  path: '/api/auth/google', httpOnly: true, sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production', maxAge: 600,
};
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const opaque = /^[A-Za-z0-9_-]{43}$/;

export function googleOwnerConfiguration() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (process.env.HALODESK_GOOGLE_ENABLED !== 'true' ||
      !clientId?.endsWith('.apps.googleusercontent.com') || !clientSecret ||
      !process.env.DATABASE_URL?.trim() || (process.env.ADMIN_SESSION_SECRET || '').length < 32) return null;
  try {
    const base = new URL(process.env.HALODESK_BASE_URL || '');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
    if (base.username || base.password || base.pathname !== '/' || base.search || base.hash ||
        (base.protocol !== 'https:' && !(local && process.env.NODE_ENV !== 'production' && base.protocol === 'http:'))) return null;
    return {clientId, clientSecret, origin: base.origin, redirectUri: base.origin + '/api/auth/google/callback'};
  } catch {
    return null;
  }
}

type GoogleConfig = NonNullable<ReturnType<typeof googleOwnerConfiguration>>;
type GoogleFlow = {verifier: string; nonce: string; owner_user_id: string | null; owner_token_version: number | null};

export async function createGoogleOwnerFlow(config: GoogleConfig, owner: OwnerUser | null) {
  const state = randomBytes(32).toString('base64url');
  const browser = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const sql = db();
  await sql`DELETE FROM google_oauth_transactions WHERE state_hash IN (
    SELECT state_hash FROM google_oauth_transactions WHERE expires_at < now() LIMIT 100
  )`;
  await sql`INSERT INTO google_oauth_transactions(state_hash,browser_hash,verifier,nonce,owner_user_id,owner_token_version)
    VALUES(${hashToken(state)},${hashToken(browser)},${verifier},${nonce},${owner?.id ?? null},${owner?.token_version ?? null})`;
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', scope: 'openid email profile',
    state, nonce, prompt: 'select_account', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString();
  return {url, browser};
}

export async function consumeGoogleOwnerFlow(state: string, browser: string) {
  if (!opaque.test(state) || !opaque.test(browser)) return null;
  const rows = await db()`DELETE FROM google_oauth_transactions WHERE state_hash=${hashToken(state)}
    AND browser_hash=${hashToken(browser)} AND expires_at>now()
    RETURNING verifier,nonce,owner_user_id,owner_token_version`;
  return (rows[0] as GoogleFlow | undefined) ?? null;
}

export async function verifyGoogleOwner(config: GoogleConfig, code: string, flow: GoogleFlow) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, redirect_uri: config.redirectUri,
      client_id: config.clientId, client_secret: config.clientSecret, code_verifier: flow.verifier,
    }),
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new OAuthDiagnosticError('Google sign-in was rejected.',401,'GOOGLE_EXCHANGE_REJECTED',{httpStatus:response.status});
  const token = (await response.json()).id_token;
  if (typeof token !== 'string' || token.length > 16_000) throw new RequestError('Missing Google identity.',401,'GOOGLE_IDENTITY_INVALID');
  const {payload} = await jwtVerify(token, googleKeys, {
    algorithms: ['RS256'], issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: config.clientId, requiredClaims: ['sub', 'exp', 'iat', 'nonce'], maxTokenAge: '10m',
  });
  if (payload.nonce !== flow.nonce || typeof payload.sub !== 'string' || !/^[!-~]{1,255}$/.test(payload.sub) ||
      (payload.azp !== undefined && payload.azp !== config.clientId) ||
      (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== config.clientId)) {
    throw new RequestError('Google identity did not match this sign-in.',401,'GOOGLE_IDENTITY_INVALID');
  }
  const email = payload.email_verified === true ? normalizeEmail(payload.email) : null;
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 120) : '';
  return {subject: payload.sub, email, name: name.length >= 2 ? name : 'Business Owner'};
}

type GoogleProfile = Awaited<ReturnType<typeof verifyGoogleOwner>>;

export async function resolveGoogleOwner(profile: GoogleProfile, flow: GoogleFlow) {
  const sql = db();
  const existing = await sql`SELECT u.* FROM owner_oauth_identities i JOIN owner_users u ON u.id=i.owner_user_id
    WHERE i.provider='google' AND i.provider_subject=${profile.subject} AND i.revoked_at IS NULL`;
  const owner = existing[0] as OwnerUser | undefined;
  if (owner) {
    if (!owner.active || (flow.owner_user_id && (owner.id !== flow.owner_user_id ||
        owner.token_version !== flow.owner_token_version || owner.force_password_change))) {
      throw new RequestError('Google account does not match this owner.', 409, 'GOOGLE_CONFLICT');
    }
    await sql`UPDATE owner_oauth_identities SET last_login_at=now() WHERE provider='google' AND provider_subject=${profile.subject}`;
    return owner;
  }
  if (flow.owner_user_id) {
    const rows = await sql`WITH eligible AS (
      SELECT * FROM owner_users WHERE id=${flow.owner_user_id} AND token_version=${flow.owner_token_version}
        AND active=true AND force_password_change=false FOR UPDATE
    ), linked AS (
      INSERT INTO owner_oauth_identities(owner_user_id,provider,provider_subject)
      SELECT id,'google',${profile.subject} FROM eligible ON CONFLICT DO NOTHING RETURNING owner_user_id
    ) SELECT e.* FROM eligible e JOIN linked l ON l.owner_user_id=e.id`;
    if (!rows.length) throw new RequestError('This Google account could not be linked.', 409, 'GOOGLE_CONFLICT');
    return rows[0] as OwnerUser;
  }

  // The verified email permits beta enrollment. A matching existing email never links an account.
  if (!ownerBetaEligible(profile.email) && !(publicSignupEnabled() && profile.email)) throw new RequestError('Google signup is invite-only.', 403, 'GOOGLE_INVITE');
  const id = randomUUID();
  try {
    const [owners] = await sql.transaction([
      sql`INSERT INTO owner_users(id,email,display_name,password_hash,force_password_change)
        VALUES(${id},${profile.email},${profile.name},NULL,false) RETURNING *`,
      sql`INSERT INTO owner_oauth_identities(owner_user_id,provider,provider_subject) VALUES(${id},'google',${profile.subject})`,
    ]);
    return owners[0] as OwnerUser;
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      throw new RequestError('Sign in to your existing owner account before linking Google.', 409, 'GOOGLE_LINK_REQUIRED');
    }
    throw error;
  }
}
