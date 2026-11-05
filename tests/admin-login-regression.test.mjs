import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('correct admin password validated before failed-login rate limiting', () => {
  const source = read('app/api/admin/login/route.ts');
  assert.ok(source.indexOf('passwordMatches(password)') < source.indexOf("const sql = db()"), 'password must be verified before failed-login IP accounting');
  assert.match(source, /Number\(count\[0\]\.hits\) > 12/);
});

test('admin session uses distinct cookie to avoid localhost version collisions', () => {
  assert.match(read('lib/auth.ts'), /ADMIN_COOKIE = 'halodesk_admin_v02'/);
});

test('login uses full navigation after success and shows errors', () => {
  const source = read('components/AdminLogin.tsx');
  assert.match(source, /window\.location\.assign\('\/dashboard'\)/);
  assert.match(source, /role="alert"/);
});
