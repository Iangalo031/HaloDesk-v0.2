import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, validPassword, normalizeEmail } from '../lib/credentials.ts';

test('secure password hashes are salted and validate only the correct password',async()=>{
  const original='Random-Long-Passphrase-1045!';
  const a=await hashPassword(original),b=await hashPassword(original);
  assert.notEqual(a,b,'same password must have different random salts');
  assert.ok(!a.includes(original),'stored hash must not reveal plaintext');
  assert.equal(await verifyPassword(original,a),true);
  assert.equal(await verifyPassword('wrong-password',a),false);
  assert.equal(await verifyPassword(original,'invalid-hash'),false);
});
test('password and email input validation',()=>{
  assert.equal(validPassword('short'),false);
  assert.equal(validPassword('a'.repeat(129)),false);
  assert.equal(validPassword('a'.repeat(12)),true);
  assert.equal(normalizeEmail('  USER@Example.COM  '),'user@example.com');
  assert.equal(normalizeEmail('bad-address'),null);
});
