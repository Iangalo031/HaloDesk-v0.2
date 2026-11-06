import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {learningScore,lowRiskCandidate,autoApprovalEligible,hasPersonalIdentifiers} from '../lib/learning-policy.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('80+ is a gate not sole criterion: repeated AI or customer claims never auto-approve',()=>{
 assert.equal(autoApprovalEligible(95,2,true,false),false);
 assert.equal(autoApprovalEligible(95,10,false,false),false);
 assert.equal(autoApprovalEligible(95,10,true,true),false);
 assert.equal(autoApprovalEligible(learningScore(5,false),5,true,false),true);
 assert.equal(lowRiskCandidate({category:'Dental clinic',question:'What treatments?',answer:'We do X',risk:'low'}),false);
 assert.equal(lowRiskCandidate({category:'Bakery',question:'What is your refund policy?',answer:'No refunds',risk:'low'}),false);
 assert.equal(lowRiskCandidate({category:'Salon',question:'Do you have chairs?',answer:'Yes, several',risk:'low'}),true);
 assert.equal(hasPersonalIdentifiers('john@example.org'),true);
});
test('v0.4.2 migration is additive and learning starts opted out',()=>{
 const sql=read('db/migrate-v0.4.2.sql');
 for(const name of ['service_import_notes','learning_settings','learning_candidates','learning_evidence','learning_audit'])assert.match(sql,new RegExp(`CREATE TABLE IF NOT EXISTS ${name}`));
 assert.match(sql,/enabled BOOLEAN NOT NULL DEFAULT false/);
 assert.doesNotMatch(sql,/DROP\s+(?:TABLE|COLUMN)|TRUNCATE\b/i);
});
test('no old Messenger conversation import, only post-opt-in staff messages',()=>{
 const source=read('lib/learning.ts'),route=read('app/api/owner/conversations/route.ts');
 assert.match(source,/role='staff' AND created_at>=/);
 assert.match(source,/role='user' AND id<.*created_at>=/);
 assert.match(source,/SELECT enabled,enabled_at FROM learning_settings/);
 assert.match(route,/learnFromNewStaffReply\(access.business/);
 assert.doesNotMatch(route,/role='assistant'[^\n]*learnFromNewStaffReply/);
});
test('owner learning routes are tenant scoped and same-origin protected',()=>{
 const source=read('app/api/owner/learning/route.ts');
 assert.match(source,/ownerBusiness/);assert.match(source,/sameOrigin/);
 assert.match(source,/business_id=\$\{access.business.id\}/);
 assert.match(source,/action==='reject'/);
 assert.match(source,/\['approve','reject','forget','edit'\]/);
});
test('import supports freeform multi-answer, skips optional questions and never fakes zero price',()=>{
 const route=read('app/api/owner/import/route.ts'),engine=read('lib/import-engine.ts'),ui=read('components/SmartImport.tsx');
 assert.match(route,/action==='chat'/);assert.match(route,/action==='finish'/);
 assert.match(engine,/service_import_notes/);assert.doesNotMatch(engine,/What is the PHP price for/);
 assert.match(ui,/One reply can clarify several details/);assert.match(ui,/Publish verified details/);
 assert.match(read('app/api/chat/route.ts'),/Informational services cannot be booked automatically/);
});
