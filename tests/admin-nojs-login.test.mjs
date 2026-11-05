import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('HTML login form submits POST natively when JavaScript is blocked', () => {
  const src = read('components/AdminLogin.tsx');
  assert.match(src, /method="post" action="\/api\/admin\/login"/);
  assert.match(src, /name="password"/);
});
test('admin endpoint supports HTML form and returns redirect with cookie', () => {
  const src = read('app/api/admin/login/route.ts');
  assert.match(src, /req\.formData\(\)/);
  assert.match(src, /NextResponse\.redirect\(new URL\('\/dashboard', req\.url\), 303\)/);
  assert.match(src, /res\.cookies\.set\(ADMIN_COOKIE, token/);
});
test('admin form errors redirect to server-rendered login page', () => {
  assert.match(read('app/api/admin/login/route.ts'), /login\?error=\$\{code\}/);
  assert.match(read('app/login/page.tsx'), /serverError/);
});
