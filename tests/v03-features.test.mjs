import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('v0.3 migration has tenant-scoped staff, hours, overlap safety and takeover',()=>{
  const sql=read('db/migrate-v0.3.sql');
  for(const part of ['CREATE TABLE IF NOT EXISTS staff_members','CREATE TABLE IF NOT EXISTS staff_hours','CREATE TABLE IF NOT EXISTS staff_blocks','UPDATE appointments a SET staff_id','ALTER TABLE appointments ALTER COLUMN staff_id SET NOT NULL','no_overlap_per_staff','CREATE TABLE IF NOT EXISTS chat_controls','CREATE TABLE IF NOT EXISTS email_events','ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ai_tier']) assert.ok(sql.includes(part),part);
  assert.doesNotMatch(sql,/DROP\s+TABLE\s+(?:IF EXISTS\s+)?(?:businesses|messages|owner_users|appointments)/i);
});
test('new owner endpoints enforce business membership and scoping',()=>{
 for(const path of ['app/api/owner/staff/route.ts','app/api/owner/appointments/route.ts','app/api/owner/conversations/route.ts']){
  const text=read(path);assert.match(text,/ownerBusiness\(/,path);assert.match(text,/business\.id/,path);assert.match(text,/sameOrigin\(/,path);
 }
});
test('staff booking uses database exclusion constraint and checks blocks',()=>{
 const booking=read('lib/booking.ts');assert.match(booking,/eligibleStaff/);assert.match(booking,/staff_blocks/);assert.match(booking,/23P01/);assert.match(booking,/notifyBooking/);
});
test('human takeover bypasses AI calls and routes direct staff replies',()=>{
 const chat=read('app/api/chat/route.ts');assert.match(chat,/mode==='human'/);assert.ok(chat.indexOf("if(controls[0]?.mode==='human')")<chat.indexOf('client.responses.create'));
 const actions=read('app/api/owner/conversations/route.ts');assert.match(actions,/['"]takeover['"]/);assert.match(actions,/['"]release['"]/);assert.match(actions,/['"]staff['"]/);
});
test('AI tier editing is platform-admin only; no API credentials exposed',()=>{
 const model=read('app/api/admin/ai-settings/route.ts');assert.match(model,/await isAdmin\(\)/);assert.match(model,/isAITier/);
 const config=read('lib/ai-model.ts');assert.match(config,/process\.env\.OPENAI_MODEL_ECONOMY/);assert.doesNotMatch(read('components/ModelSettings.tsx'),/OPENAI_API_KEY/);
});
test('booking email is disabled without provider credentials and audited',()=>{
 const src=read('lib/notifications.ts');assert.match(src,/if\(apiKey && sender\)/);assert.match(src,/email_events/);assert.match(src,/Idempotency-Key/);
});

test('scheduled reminder requires a private server-side secret',()=>{
  const route=read('app/api/internal/reminders/route.ts');assert.match(route,/REMINDER_CRON_SECRET/);assert.match(route,/timingSafeEqual/);assert.match(route,/reminder_claims/);
  assert.match(read('netlify/functions/reminders.ts'),/schedule:'0 \* \* \* \*'/);
});
