import {boundedJson} from '@/lib/request-security';
import {NextResponse} from 'next/server';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {db} from '@/lib/db';
export const runtime='nodejs';export const dynamic='force-dynamic';
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
 const access=await ownerBusiness(new URL(req.url).searchParams.get('slug')||'');
 if(!access)return NextResponse.json({error:'Unauthorized.'},{status:403});
 const sql=db();
 const settings=await sql`SELECT enabled,enabled_at FROM learning_settings WHERE business_id=${access.business.id}`;
 const candidates=await sql`SELECT id,topic_key,question,answer,risk,status,confidence,evidence_count,updated_at
   FROM learning_candidates WHERE business_id=${access.business.id} ORDER BY updated_at DESC LIMIT 35`;
 const audit=await sql`SELECT action,actor,detail,created_at FROM learning_audit WHERE business_id=${access.business.id} ORDER BY id DESC LIMIT 20`;
 return NextResponse.json({enabled:settings[0]?.enabled||false,auto_approve:process.env.HALODESK_LEARNING_AUTO_APPROVE==='true',enabled_at:settings[0]?.enabled_at||null,candidates,audit},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
 try{
  const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
  if(!access)return NextResponse.json({error:'Unauthorized.'},{status:403});
  const sql=db(),action=String(body.action||'');
  if(action==='enable'||action==='disable'){
   const enabled=action==='enable';
   await sql`INSERT INTO learning_settings(business_id,enabled,enabled_at) VALUES(${access.business.id},${enabled},${enabled?new Date().toISOString():null})
     ON CONFLICT(business_id) DO UPDATE SET enabled=EXCLUDED.enabled,enabled_at=CASE WHEN EXCLUDED.enabled THEN now() ELSE NULL END,updated_at=now()`;
   await sql`INSERT INTO learning_audit(business_id,action,actor,detail) VALUES(${access.business.id},${action},${access.owner.id},'Owner changed future-conversation learning setting')`;
   return NextResponse.json({ok:true,enabled});
  }
  const id=String(body.id||'');
  if(!idPattern.test(id)||!['approve','reject','forget','edit'].includes(action))return NextResponse.json({error:'Invalid candidate/action.'},{status:400});
  const rows=await sql`SELECT id,question,answer,status FROM learning_candidates WHERE id=${id} AND business_id=${access.business.id}`;
  if(!rows.length)return NextResponse.json({error:'Suggestion not found.'},{status:404});
  const item=rows[0];
  if(action==='edit'){
   const question=typeof body.question==='string'?body.question.trim():'';
   const answer=typeof body.answer==='string'?body.answer.trim():'';
   if(question.length<4||question.length>250||answer.length<2||answer.length>1500)return NextResponse.json({error:'Question or answer is invalid.'},{status:400});
   if(item.status==='approved')return NextResponse.json({error:'Edit the approved FAQ in Business Brain → Saved answers instead.'},{status:409});
   const matches=await sql`SELECT id FROM business_faqs WHERE business_id=${access.business.id} AND lower(question)=lower(${question}) LIMIT 1`;
   if(matches.length)return NextResponse.json({error:'An FAQ with this question already exists. Review it in Business Brain → Saved answers.'},{status:409});
   await sql.transaction([
    sql`UPDATE learning_candidates SET question=${question},answer=${answer},status='approved',updated_at=now() WHERE id=${id} AND business_id=${access.business.id}`,
    sql`INSERT INTO business_faqs(business_id,question,answer) VALUES(${access.business.id},${question},${answer}) ON CONFLICT(business_id,question) DO NOTHING`
   ]);
  }else if(action==='approve'){
   // Owner authorization, not score, grants approval to otherwise high-risk informational facts.
   const faq=await sql`SELECT id,answer FROM business_faqs WHERE business_id=${access.business.id} AND lower(question)=lower(${item.question}) LIMIT 1`;
   if(faq.length&&faq[0].answer!==item.answer)return NextResponse.json({error:'Existing FAQ has a different answer. Edit or remove it first.'},{status:409});
   await sql`INSERT INTO business_faqs(business_id,question,answer) VALUES(${access.business.id},${item.question},${item.answer}) ON CONFLICT(business_id,question) DO NOTHING`;
   await sql`UPDATE learning_candidates SET status='approved',updated_at=now() WHERE id=${id} AND business_id=${access.business.id}`;
  }else if(action==='reject'){
   if(item.status==='approved')await sql`DELETE FROM business_faqs WHERE business_id=${access.business.id} AND question=${item.question} AND answer=${item.answer}`;
   await sql`UPDATE learning_candidates SET status='rejected',updated_at=now() WHERE id=${id} AND business_id=${access.business.id}`;
  }else{
   // Forget never overwrites an owner-edited FAQ. It only removes an exact matching candidate FAQ.
   if(item.status==='approved')await sql`DELETE FROM business_faqs WHERE business_id=${access.business.id} AND question=${item.question} AND answer=${item.answer}`;
   await sql`DELETE FROM learning_candidates WHERE id=${id} AND business_id=${access.business.id}`;
  }
  await sql`INSERT INTO learning_audit(business_id,action,actor,detail) VALUES(${access.business.id},${action},${access.owner.id},${String(item.question).slice(0,200)})`;
  return NextResponse.json({ok:true});
 }catch(e){console.error('Learning settings action failed',e);return NextResponse.json({error:'Learning action failed.'},{status:503});}
}
