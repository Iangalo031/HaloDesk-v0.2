import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = relative => readFileSync(new URL(`../${relative}`,import.meta.url),'utf8');

test('owner business authorization checks the membership table and owner identity',()=>{
  const src=read('lib/owner-auth.ts');
  assert.match(src,/ownerBusiness\(slug/);
  assert.match(src,/JOIN business_memberships/);
  assert.match(src,/m\.owner_user_id=\$\{owner\.id\}/);
  assert.match(src,/owner\.force_password_change/);
  assert.match(src,/payload\.role!=='business_owner'/);
});
test('private owner screens validate membership for each slug',()=>{
  for(const name of ['app/owner/[slug]/page.tsx','app/owner/[slug]/brain/page.tsx','app/owner/[slug]/settings/page.tsx','app/owner/[slug]/staff/page.tsx','app/owner/[slug]/bookings/page.tsx','app/owner/[slug]/conversations/page.tsx','app/owner/[slug]/conversations/[session]/page.tsx']){
    assert.match(read(name),/ownerBusiness\(slug\)/,`${name} must check membership`);
  }
});
test('owner mutation routes validate membership and scope writes to tenant IDs',()=>{
  const settings=read('app/api/owner/businesses/[slug]/route.ts');
  const services=read('app/api/owner/services/route.ts');
  for(const src of [settings,services]){
    assert.match(src,/ownerBusiness\(/);
    assert.match(src,/business_memberships/);
    assert.match(src,/access\.business\.id/);
    assert.match(src,/access\.owner\.id/);
  }
});
test('SQL migration only adds tenant accounts and memberships without dropping data',()=>{
  const src=read('db/migrate-v0.2.sql').replace(/^--.*$/gm,'');
  assert.doesNotMatch(src,/\b(?:DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE\s+(?:businesses|services|appointments|messages))\b/i);
  assert.match(src,/CREATE TABLE IF NOT EXISTS owner_users/);
  assert.match(src,/CREATE TABLE IF NOT EXISTS business_memberships/);
});
