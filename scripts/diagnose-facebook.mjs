import nextEnv from '@next/env';
import {facebookReadiness} from '../lib/facebook/config.ts';
import {inspectFacebookSchema} from '../lib/facebook/schema.ts';
import {safeSqlState} from '../lib/oauth-diagnostics.ts';
nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){}});
const status=facebookReadiness();
console.log('HaloDesk Facebook OAuth diagnosis (read-only; values hidden)');
for(const setting of ['HALODESK_FACEBOOK_ENABLED','META_FACEBOOK_APP_ID','META_FACEBOOK_APP_SECRET','META_FACEBOOK_GRAPH_VERSION','META_TOKEN_ENCRYPTION_KEY','HALODESK_BASE_URL','DATABASE_URL','ADMIN_SESSION_SECRET'])console.log(setting+':',status.issues.includes(setting)?'MISSING, DISABLED OR INVALID':'SET');
for(const setting of ['META_FACEBOOK_CONFIG_ID','META_FACEBOOK_LOGIN_CONFIG_ID'])console.log(setting+':',status.issues.includes(setting)?'INVALID':process.env[setting]?'SET (value hidden)':'NOT SET (explicit-scope login flow; confirm support in your Meta app)');
if(status.origin)console.log('Callback URI:',status.origin+'/api/auth/facebook/callback');
console.log('Environment readiness:',status.ready?'SETTINGS PRESENT — provider permissions and credentials are not verified':'INCOMPLETE');
console.log('OPENAI_API_KEY for Page analysis:',process.env.OPENAI_API_KEY?.trim()?'SET (value hidden)':'MISSING (Facebook sign-in itself does not need AI)');
if(!status.ready)process.exitCode=1;
if(process.argv.includes('--check-db')){
 if(!process.env.DATABASE_URL){console.log('Schema lookup: SKIPPED (no connection configured)');process.exitCode=1;}
 else try{
  const {neon}=await import('@neondatabase/serverless'),sql=neon(process.env.DATABASE_URL);
  const [row]=await sql`SELECT to_regclass('public.owner_oauth_identities') AS identities,to_regclass('public.facebook_oauth_transactions') AS flows,to_regclass('public.owner_facebook_connections') AS connections,to_regclass('public.owner_facebook_pages') AS pages,to_regclass('public.facebook_deauth_receipts') AS receipts`;
  for(const [name,present] of Object.entries(row)){console.log(name+' table:',present?'FOUND':'MISSING');if(!present)process.exitCode=1;}
  const columns=await sql`SELECT table_name,column_name,is_nullable FROM information_schema.columns WHERE table_schema='public' AND ((table_name='owner_users' AND column_name IN('email','password_hash')) OR (table_name='preview_sessions' AND column_name IN('owner_user_id','facebook_page_id','workspace_business_id')))`;
  const migrated=columns.length===5&&columns.filter(c=>c.table_name==='owner_users').every(c=>c.is_nullable==='YES');console.log('v0.6 columns:',migrated?'FOUND':'MIGRATION REQUIRED');if(!migrated)process.exitCode=1;
  const current=await inspectFacebookSchema(sql);
  console.log('OAuth schema through v0.9.5:',current.ready?'FOUND':'MIGRATION REQUIRED');
  if(current.missingTables.length)console.log('Missing tables:',current.missingTables.join(', '));
  if(current.missingColumns.length)console.log('Missing columns:',current.missingColumns.join(', '));
  if(current.nonNullable.length)console.log('Columns that must allow NULL:',current.nonNullable.join(', '));
  if(!current.ready)process.exitCode=1;
  console.log('Only schema metadata was read. No migration or Meta API request was made.');
 }catch(error){console.log('Schema lookup: FAILED (connection details hidden). No migration was run.');const code=safeSqlState(error);if(code)console.log('Database SQLSTATE:',code);process.exitCode=1;}
}else console.log('No database or Meta API request was made. Add -- --check-db for a read-only schema lookup.');
