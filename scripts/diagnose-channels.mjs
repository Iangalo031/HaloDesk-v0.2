import nextEnv from '@next/env';
import {channelReadiness} from '../lib/channels.ts';
import {googleOwnerConfiguration} from '../lib/google-owner.ts';
nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){}});
const config=channelReadiness();
console.log('HaloDesk OAuth and channel readiness (values hidden)');
console.log('Google sign-in:',googleOwnerConfiguration()?'SETTINGS PRESENT':'INCOMPLETE OR OFF');
console.log('Public enrollment:',process.env.HALODESK_PUBLIC_SIGNUP_ENABLED==='true'?'OPEN':'OFF / INVITED ONLY');
for(const name of ['messenger','instagram','whatsapp'])console.log(name+':',config[name]?'SETTINGS PRESENT':'INCOMPLETE OR OFF');
for(const name of ['META_WEBHOOK_VERIFY_TOKEN','REMINDER_CRON_SECRET'])console.log(name+':',(process.env[name]||'').length>=32?'SET':'MISSING OR SHORT');
console.log('No provider credentials or permissions have been verified.');
if(process.argv.includes('--check-db')){
 try{
  const {neon}=await import('@neondatabase/serverless');const sql=neon(process.env.DATABASE_URL);
  const tables=['owner_trial_workspaces','business_channels','channel_conversations','channel_incoming','channel_outgoing','channel_signup_transactions','channel_worker_lease','messenger_booking_reviews'];
  for(const name of tables){const [row]=await sql`SELECT to_regclass(${'public.'+name}) AS present`;console.log(name+':',row.present?'FOUND':'MISSING');if(!row.present)process.exitCode=1;}
  const [columns]=await sql`SELECT count(*)::int AS count FROM information_schema.columns WHERE table_schema='public' AND ((table_name='facebook_oauth_transactions' AND column_name IN ('business_id','channel_provider')) OR (table_name='owner_facebook_connections' AND column_name='scopes') OR (table_name='messages' AND column_name='channel_event_id'))`;
  console.log('v0.9.5 columns:',columns.count===4?'FOUND':'MIGRATION REQUIRED');if(columns.count!==4)process.exitCode=1;
  const [delivery]=await sql`SELECT count(*)::int AS count FROM information_schema.columns
    WHERE table_schema='public' AND table_name='channel_outgoing' AND column_name IN ('media_status','send_started_at')`;
  console.log('v0.9.28 delivery columns:',delivery.count===2?'FOUND':'MIGRATION REQUIRED');if(delivery.count!==2)process.exitCode=1;
 }catch{console.log('Schema lookup FAILED. Connection details hidden; no changes made.');process.exitCode=1;}
}else console.log('No database or provider request made. Add -- --check-db for schema presence only.');
