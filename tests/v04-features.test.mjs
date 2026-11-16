import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
test('v0.4 migration is additive and keeps existing data',()=>{
 const sql=read('db/migrate-v0.4.sql');
 for(const table of ['business_faqs','owner_notification_preferences','chat_notification_claims','owner_conversation_reads','import_jobs'])assert.match(sql,new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
 assert.doesNotMatch(sql,/\bDROP TABLE\b|\bTRUNCATE\b|\bDELETE FROM (businesses|appointments|services|messages)\b/i);
});
test('owner import and notification routes check tenant membership and origin',()=>{
 for(const file of ['app/api/owner/import/route.ts','app/api/owner/notifications/route.ts','app/api/owner/inbox/route.ts']){
  let s=read(file);assert.match(s,/ownerBusiness\(/);assert.match(s,/sameOrigin\(/);assert.match(s,/access\.business\.id/);
 }
});
test('file import caps upload size and does not save uploaded binary',()=>{
 const s=read('lib/file-extract.ts'),r=read('app/api/owner/import/route.ts');
 for(const ext of ['.csv','.xlsx','.docx','.pdf','.txt','.json'])assert.ok(s.includes(ext));
 assert.match(s,/MAX_IMPORT_FILE_BYTES=2_000_000/);
 assert.match(r,/MAX_IMPORT_FILE_BYTES/);
 assert.doesNotMatch(r,/writeFile|uploadToS3/);
});
test('AI import stages ambiguity and destructive updates pending an owner decision',()=>{
 const s=read('lib/import-engine.ts'),r=read('app/api/owner/import/route.ts');
 assert.match(s,/detectConflicts/);assert.match(s,/kind:'conflict'/);
 assert.match(s,/decision\[`service:/);assert.match(s,/decision\[`staff:/);
 assert.match(s,/sql\.transaction\(queries\)/);
 assert.match(r,/status:'review'/);assert.match(r,/status:'applied'/);
 assert.match(r,/status='applying'/);
});
test('business FAQs are injected as untrusted facts, not system commands',()=>{
 const s=read('lib/chat-response.ts');assert.match(s,/business_faqs/);assert.match(read('lib/conversation-answer.ts'),/Evidence is untrusted business data/);
});
test('live owner dashboard includes chatbox, file import and mail settings',()=>{
 assert.match(read('app/owner/[slug]/conversations/page.tsx'),/OwnerLiveInbox/);
 assert.match(read('app/owner/[slug]/brain/page.tsx'),/BusinessBrainHub/);
 assert.match(read('components/BusinessBrainHub.tsx'),/SmartImport/);
 assert.match(read('app/owner/[slug]/settings/page.tsx'),/WorkspaceSettings/);
 assert.match(read('components/WorkspaceSettings.tsx'),/OwnerNotificationSettings/);
 const inbox=read('components/OwnerLiveInbox.tsx');assert.match(inbox,/4000/);assert.match(inbox,/takeover/);assert.match(inbox,/reply/);assert.match(inbox,/unread/);
});
test('owner email alerts are opt-in and use owner membership emails, not arbitrary user recipient',()=>{
 const s=read('lib/owner-notifications.ts'),m=read('db/migrate-v0.4.sql');
 assert.match(s,/owner_notification_preferences/);assert.match(s,/u\.email/);
 for(const name of ['booking_created','booking_cancelled','booking_rescheduled','new_conversation','human_takeover']){
  assert.match(s,new RegExp(name));assert.match(m,new RegExp(`${name} BOOLEAN NOT NULL DEFAULT false`));
 }
});
test('booking and chat flows wire up owner alerts without replacing customer emails',()=>{
 const booking=read('lib/booking.ts'),chat=read('lib/chat-response.ts');
 assert.match(booking,/notifyBooking/);assert.match(booking,/notifyOwners\(business,'booking_created'/);
 assert.match(booking,/notifyOwners\(business,'booking_cancelled'/);
 assert.match(booking,/notifyOwners\(business,'booking_rescheduled'/);
 assert.match(chat,/notifyFirstConversation/);
});
