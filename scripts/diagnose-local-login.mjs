import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Run: node --env-file=.env.local scripts/diagnose-local-login.mjs
// Reports config health ONLY; never prints passwords, keys or connection strings.
console.log('HaloDesk local admin diagnosis');
console.log('Working folder:', process.cwd());
console.log('Node.js:', process.version);
console.log('.env.local present:', existsSync(resolve('.env.local')) ? 'YES' : 'NO');

function show(name, min) {
  const value = process.env[name];
  const okay = typeof value === 'string' && value.length >= min;
  console.log(`${name}: ${okay ? 'OK' : 'MISSING OR INVALID'}`);
  return okay;
}
const hasPassword = show('ADMIN_PASSWORD', 12);
const hasSecret = show('ADMIN_SESSION_SECRET', 32);
const hasDatabase = show('DATABASE_URL', 12);
console.log('OPENAI_API_KEY (not needed for admin login):', process.env.OPENAI_API_KEY ? 'SET' : 'MISSING');

if (hasDatabase) {
  try {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(process.env.DATABASE_URL);
    const result = await sql`SELECT to_regclass('public.rate_limits') AS limit_table, to_regclass('public.businesses') AS business_table, to_regclass('public.owner_users') AS owner_table`;
    const row = result[0];
    console.log('Neon connection: OK');
    console.log('rate_limits table:', row?.limit_table ? 'FOUND' : 'MISSING');
    console.log('businesses table:', row?.business_table ? 'FOUND' : 'MISSING');
    console.log('owner_users table (v0.2 migration):', row?.owner_table ? 'FOUND' : 'MISSING');
  } catch (err) {
    console.log('Neon connection: ERROR');
    console.log('Error category:', err?.name || 'Unknown');
    // Do not echo error.message: some database SDK errors can contain connection details.
    console.log('Verify the Neon connection string and network access in .env.local.');
  }
}
if (!hasPassword || !hasSecret) process.exitCode = 1;
