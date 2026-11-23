import nextEnv from '@next/env';
import {googleOwnerReadiness} from '../lib/google-config.ts';
nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){}});
const readiness=googleOwnerReadiness();
console.log('Google sign-in configuration:',readiness.ready?'READY FOR A PROVIDER TEST':'NEEDS ATTENTION');
for(const name of ['HALODESK_GOOGLE_ENABLED','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','DATABASE_URL','ADMIN_SESSION_SECRET','HALODESK_BASE_URL']){
 console.log(name+': '+(readiness.placeholders.includes(name)?'PLACEHOLDER — replace with your real Google OAuth credential':readiness.issues.includes(name)?'MISSING, DISABLED OR INVALID':'SET (value hidden)'));
}
if(readiness.origin){
 console.log('Open sign-in at: '+readiness.origin+'/owner/login');
 console.log('Authorized redirect URI: '+readiness.redirectUri);
}
console.log('HaloDesk enrollment:',process.env.HALODESK_PUBLIC_SIGNUP_ENABLED==='true'?'Public signup enabled':'Closed testing; existing accounts and invited emails only');
console.log('Google scopes: openid email profile. No Gmail inbox access.');
if(process.argv.includes('--check-db')){
 if(!process.env.DATABASE_URL){console.log('Database schema: SKIPPED (no connection configured)');process.exitCode=1;}
 else{
 try{
  const {neon}=await import('@neondatabase/serverless');
  const sql=neon(process.env.DATABASE_URL);
  const [schema]=await sql`SELECT to_regclass('public.owner_users') IS NOT NULL AS owners,
   to_regclass('public.owner_oauth_identities') IS NOT NULL AS identities,
   to_regclass('public.google_oauth_transactions') IS NOT NULL AS google_flows,
   to_regclass('public.owner_trial_workspaces') IS NOT NULL AS trials`;
  for(const [name,present]of Object.entries(schema))console.log('Schema '+name+': '+(present?'FOUND':'MISSING'));
  if(Object.values(schema).some(value=>value!==true))process.exitCode=1;
 }catch{console.log('Database schema: UNAVAILABLE (connection details hidden)');process.exitCode=1;}
}
}
else console.log('No database or Google API request was made. Add -- --check-db for a read-only schema check.');
if(!readiness.ready)process.exitCode=1;
console.log('Read-only check. No account, credential, database, Google Cloud, or deployment setting was changed.');
