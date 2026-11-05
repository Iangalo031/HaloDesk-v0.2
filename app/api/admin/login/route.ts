import {boundedRequest} from '@/lib/request-security';
import {sameOrigin} from '@/lib/owner-auth';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, makeToken, passwordMatches } from '@/lib/auth';
import { db } from '@/lib/db';
import { createHmac } from 'node:crypto';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  // The admin is authenticated with an environment password, not a DB account.
  // v0.2.1 used to increment the IP limit before validating the password.
  // That mistakenly locked legitimate admins out after repeated successful logins.
  const isHtmlForm = (req.headers.get('content-type') || '').includes('application/x-www-form-urlencoded');
  const fail = (error: string, status: number, code: 'invalid' | 'locked' | 'unavailable') =>
    isHtmlForm
      ? NextResponse.redirect(new URL(`/login?error=${code}`, req.url), 303)
      : NextResponse.json({ error }, { status });
  try {
    req=await boundedRequest(req,8_000);
    const body: unknown = isHtmlForm
      ? Object.fromEntries((await req.formData()).entries())
      : await req.json().catch(() => null);
    const password = body && typeof body === 'object' && 'password' in body
      ? (body as { password?: unknown }).password : undefined;

    if (typeof password === 'string' && password.length <= 512 && passwordMatches(password)) {
      const token = await makeToken();
      const res = isHtmlForm
        ? NextResponse.redirect(new URL('/dashboard', req.url), 303)
        : NextResponse.json({ ok: true });
      res.cookies.set(ADMIN_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
        maxAge: 12 * 60 * 60,
      });
      // Valid logins are never blocked by the failed-password IP limit.
      return res;
    }

    // Count only FAILED admin-password attempts. Prevent guessing without
    // locking out a genuine admin who already has the correct password.
    const ip = req.headers.get('x-nf-client-connection-ip')
      || req.headers.get('x-forwarded-for')?.split(',')[0]
      || 'unknown';
    const secret = process.env.ADMIN_SESSION_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error('ADMIN_SESSION_SECRET is missing or too short');
    }
    const key = 'login:' + createHmac('sha256', secret).update(ip).digest('hex');
    const sql = db();
    const count = await sql`
      INSERT INTO rate_limits(key, bucket, hits)
      VALUES (${key}, date_trunc('hour', now()), 1)
      ON CONFLICT(key, bucket)
      DO UPDATE SET hits = rate_limits.hits + 1
      RETURNING hits
    `;
    if (Number(count[0].hits) > 12) {
      return fail('Too many failed login attempts. Try again later.', 429, 'locked');
    }
    return fail('Invalid admin password.', 401, 'invalid');
  } catch (err) {
    console.error('[HaloDesk] Admin login failed:', err);
    return fail('Admin login unavailable. Check .env.local and the local server terminal.', 503, 'unavailable');
  }
}
