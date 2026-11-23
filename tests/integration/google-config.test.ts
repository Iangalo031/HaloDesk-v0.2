import {describe,it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {googleOwnerReadiness,googleOwnerCredentials} from '@/lib/google-config';
const configured={HALODESK_GOOGLE_ENABLED:'true',GOOGLE_CLIENT_ID:'123-halo.apps.googleusercontent.com',
 GOOGLE_CLIENT_SECRET:'GOCSPX-test-only-private-value',DATABASE_URL:'postgresql://private:test@db.invalid/halodesk',
 ADMIN_SESSION_SECRET:'test-only-session-secret-at-least-32-characters',HALODESK_BASE_URL:'https://halodesk-ai.com',NODE_ENV:'production' as const};
describe('Google login configuration',()=>{
 it('builds the exact callback without requiring Meta or the Gmail API',()=>{
  const result=googleOwnerReadiness(configured);
  expect(result).toMatchObject({ready:true,origin:'https://halodesk-ai.com',redirectUri:'https://halodesk-ai.com/api/auth/google/callback'});
  expect(JSON.stringify(result)).not.toContain(configured.GOOGLE_CLIENT_SECRET);
  expect(JSON.stringify(result)).not.toContain(configured.DATABASE_URL);
 });
 it('rejects common placeholders rather than treating populated fields as a working OAuth client',()=>{
  for(const client of ['your-web-client-id.apps.googleusercontent.com','YOUR_CLIENT_ID_HERE','<client-id>']){
   const result=googleOwnerReadiness({...configured,GOOGLE_CLIENT_ID:client});expect(result.ready).toBe(false);expect(result.placeholders).toContain('GOOGLE_CLIENT_ID');
  }
  for(const secret of ['your-google-client-secret','REPLACE_ME','placeholder','<client-secret>','CLIENT_SECRET_HERE']){
   expect(googleOwnerCredentials({...configured,GOOGLE_CLIENT_SECRET:secret})).toBeNull();
   expect(googleOwnerReadiness({...configured,GOOGLE_CLIENT_SECRET:secret}).placeholders).toContain('GOOGLE_CLIENT_SECRET');
  }
 });
 it('rejects unsafe callback origins and supports loopback HTTP only for local development',()=>{
  for(const base of ['http://halodesk-ai.com','https://user:pass@halodesk-ai.com','https://halodesk-ai.com/path','https://halodesk-ai.com/?query=1','https://halodesk-ai.com/#fragment','not-a-url']){
   expect(googleOwnerReadiness({...configured,HALODESK_BASE_URL:base}).issues).toContain('HALODESK_BASE_URL');
  }
  expect(googleOwnerReadiness({...configured,HALODESK_BASE_URL:'http://localhost:3000'}).ready).toBe(false);
  expect(googleOwnerReadiness({...configured,HALODESK_BASE_URL:'http://localhost:3000',NODE_ENV:'development'}).redirectUri).toBe('http://localhost:3000/api/auth/google/callback');
 });
 it('checks settings without printing secrets or making a database request by default',()=>{
  const output=execFileSync(process.execPath,['--import','tsx','scripts/diagnose-google.mjs'],{cwd:process.cwd(),env:{...process.env,...configured,HALODESK_PUBLIC_SIGNUP_ENABLED:'false'},encoding:'utf8'});
  expect(output).toContain('READY FOR A PROVIDER TEST');expect(output).toContain('No database or Google API request was made');
  expect(output).toContain('https://halodesk-ai.com/api/auth/google/callback');
  for(const secret of [configured.GOOGLE_CLIENT_SECRET,configured.DATABASE_URL,configured.ADMIN_SESSION_SECRET])expect(output).not.toContain(secret);
 });
});
