import nextEnv from '@next/env';
import {existsSync} from 'node:fs';
import {previewConfiguration} from '../lib/preview-config.ts';

// Loads the same development env-file precedence as `next dev`. Never writes a file.
nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){}});
const config=previewConfiguration();
console.log('HaloDesk live-preview diagnosis (read-only)');
console.log('.env.local:',existsSync('.env.local')?'FOUND':'NOT FOUND (existing process environment may still provide settings)');
console.log('HALODESK_PUBLIC_PREVIEW_ENABLED:',config.enabled?'ENABLED':'OFF');
console.log('HALODESK_OWNER_PREVIEW_ENABLED:',config.ownerEnabled?'ENABLED — owner sign-in required':'OFF');
console.log('HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED:',config.guestWebsiteEnabled?'ENABLED — public website demo':'OFF');
for(const name of ['DATABASE_URL','OPENAI_API_KEY','ADMIN_SESSION_SECRET'])console.log(name+':',config.missing.includes(name)?name==='ADMIN_SESSION_SECRET'?'MISSING OR SHORTER THAN 32 CHARACTERS':'MISSING':'SET (value hidden)');
console.log('Environment readiness:',config.ready?'SETTINGS PRESENT — does not verify credentials, provider access, or database schema':'INCOMPLETE');
console.log('Facebook:', 'No Meta Page connection is installed. Use your own screenshots, menu, or business document.');
if(!config.ready)process.exitCode=1;

if(process.argv.includes('--check-db')){
 if(config.missing.includes('DATABASE_URL')){console.log('Database schema check: SKIPPED (no connection configured)');process.exitCode=1;}
 else try{
  const {neon}=await import('@neondatabase/serverless');
  const sql=neon(process.env.DATABASE_URL);
  // Schema presence only: no business rows, migrations, or data changes.
  const [row]=await sql`SELECT to_regclass('public.rate_limits') AS rate_limits, to_regclass('public.preview_sessions') AS preview_sessions`;
  for(const name of ['rate_limits','preview_sessions']){console.log(name+' table:',row?.[name]?'FOUND':'MISSING');if(!row?.[name])process.exitCode=1;}
  if(!row?.preview_sessions)console.log('On an existing v0.4.2 DEVELOPMENT database, review db/migrate-v0.5.sql. No migration was run.');
 }catch{
  console.log('Database schema check: FAILED. Check the connection and network locally. Connection details are hidden.');process.exitCode=1;
 }
}else console.log('Database connection/schema: NOT CHECKED. Add -- --check-db for a read-only schema lookup. No AI request was made.');
