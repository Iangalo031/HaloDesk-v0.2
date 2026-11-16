import {WebsiteReadError} from '@/lib/website-errors';
import {NextResponse} from 'next/server';
import {ownerBusiness,sameOrigin} from '@/lib/owner-auth';
import {boundedRequest,boundedJson} from '@/lib/request-security';
import {getPreview} from '@/lib/preview-session';
import {db} from '@/lib/db';
import {MAX_IMPORT_FILE_BYTES,extractUpload} from '@/lib/file-extract';
import {MAX_TOTAL_PHOTOS_BYTES,MAX_PHOTO_BYTES,MAX_PHOTOS,preparePhotos,type ImportPhoto} from '@/lib/photo-extract';
import {extractWebsite} from '@/lib/website-extract';
import {applyImportedDraft,detectConflicts,structureImport,validateImport,WEBSITE_ANALYSIS_BUDGET_MS,WebsiteAnalysisTimeoutError,type ImportDraft,type ImportQuestion} from '@/lib/import-engine';
import {buildWebsiteKnowledge} from '@/lib/website-knowledge';
import {matchWebsiteProducts} from '@/lib/preview-catalog';
import {reviewedWebsiteFields} from '@/lib/website-review';
export const runtime='nodejs';export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function summary(draft:ImportDraft){return {services:draft.services.length,informational:draft.services.filter(s=>s.duration_minutes===null||s.price===null||s.price_mode!=='exact'||s.duration_mode!=='exact').length,staff:draft.staff.length,faqs:draft.faqs.length,hours:!!(draft.business.open_time||draft.business.open_days.length),warnings:draft.warnings};}
export async function GET(req:Request){
 const url=new URL(req.url),access=await ownerBusiness(url.searchParams.get('slug')||'');
 if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
 const sql=db();
 const [jobs,published]=await Promise.all([
  sql`SELECT id,revision,filename,status,questions,
      CASE WHEN status='review' THEN draft ELSE draft-ARRAY['websiteKnowledge','websiteFacts','products','websiteCoverage']::text[] END AS draft,
      answers,owner_chat,report,created_at,applied_at FROM import_jobs WHERE business_id=${access.business.id} AND owner_user_id=${access.owner.id}
      ORDER BY created_at DESC LIMIT 12`,
  sql`SELECT draft->'websiteCoverage' AS coverage FROM import_jobs WHERE business_id=${access.business.id} AND status='applied'
      AND (jsonb_typeof(draft->'websiteKnowledge')='array' OR jsonb_typeof(draft->'products')='array' OR jsonb_typeof(draft->'websiteFacts')='array')
      ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1`,
 ]);
 return NextResponse.json({jobs,websiteCoverage:published[0]?.coverage??null},{headers:{'Cache-Control':'no-store'}});
}
async function importedTooOften(access:NonNullable<Awaited<ReturnType<typeof ownerBusiness>>>):Promise<boolean>{
 const sql=db(),key=`owner-import:${access.owner.id}:${access.business.id}`;
 const counts=await sql`INSERT INTO rate_limits(key,bucket,hits) VALUES (${key},date_trunc('hour',now()),1)
  ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`;
 return Number(counts[0].hits)>10;
}
export async function POST(req:Request){
 const websiteDeadline=performance.now()+WEBSITE_ANALYSIS_BUDGET_MS;
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
 const length=Number(req.headers.get('content-length')||0);
 // 5.5 MB for the photo payload, with some multipart overhead.
 if(length>6_000_000)return NextResponse.json({error:'Upload is too large (6 MB request limit).'}, {status:413});
 try{
  req=await boundedRequest(req,6_000_000);
  let slug='',filename='',text='',truncated=false,photos:ImportPhoto[]=[];
  const contentType=req.headers.get('content-type')||'';
  if(contentType.startsWith('application/json')){
   if(length>8_000)return NextResponse.json({error:'Invalid website import request.'},{status:413});
   const body=await boundedJson(req,8_000);slug=String(body.slug||'');
   const access=await ownerBusiness(slug);
   if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
   if(await importedTooOften(access))return NextResponse.json({error:'Import limit reached (10 per hour). Try again later.'},{status:429});
   if(body.preview===true){
    const preview=await getPreview(req);
    if(!preview.reviewed)return NextResponse.json({error:'Review the preview first.'},{status:409});
    const draft={...validateImport(preview.draft),...reviewedWebsiteFields(preview.draft)};
    if(draft.websiteKnowledge?.length||draft.websiteFacts?.length||draft.products?.length)
     draft.questions=draft.questions.filter(question=>question.id!=='source:no-data');
    return await stageDraft(access,draft,'Reviewed public preview');
   }
   const website=await extractWebsite(String(body.url||''),{includeCatalog:true});
   filename=`Website: ${website.source}`.slice(0,150);
   return await stageImport(access,{filename,text:website.text,truncated:website.truncated,photos,website,websiteDeadline});
  }
  if(!contentType.includes('multipart/form-data'))return NextResponse.json({error:'Submit a business file, photo, or website URL.'},{status:415});
  const form=await req.formData();slug=String(form.get('slug')||'');
  const access=await ownerBusiness(slug);
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  if(await importedTooOften(access))return NextResponse.json({error:'Import limit reached (10 per hour). Try again later.'},{status:429});
  const files=form.getAll('files').filter((item):item is File=>item instanceof File);
  // v0.4 compatibility: single file field was named "file".
  if(!files.length){const legacy=form.get('file');if(legacy instanceof File)files.push(legacy);}
  if(!files.length)return NextResponse.json({error:'Choose a business file or up to 3 photos.'},{status:400});
  const images=files.filter(f=>/\.(jpe?g|png|webp)$/i.test(f.name));
  if(images.length){
   if(images.length!==files.length)return NextResponse.json({error:'Upload photos together or one document at a time; do not mix them.'},{status:400});
   if(files.length>MAX_PHOTOS||files.some(f=>f.size>MAX_PHOTO_BYTES)||files.reduce((a,f)=>a+f.size,0)>MAX_TOTAL_PHOTOS_BYTES)
    return NextResponse.json({error:'Maximum 3 photos, 2.5 MB each and 5.5 MB total. Try smaller JPG images.'},{status:413});
   photos=await preparePhotos(files);filename=files.map(f=>f.name).join(', ').slice(0,150);
  }else{
   if(files.length!==1||files[0].size>MAX_IMPORT_FILE_BYTES)return NextResponse.json({error:'Upload one document of at most 2 MB.'},{status:413});
   const extracted=await extractUpload(files[0]);text=extracted.text;truncated=extracted.truncated;filename=files[0].name.slice(0,150);
  }
  return await stageImport(access,{filename,text,truncated,photos});
 }catch(e){
  if(e instanceof WebsiteReadError && e.code==='MARKETPLACE_CATALOG_REQUIRED')return NextResponse.json({error:e.message,code:e.code},{status:422});
  if(e instanceof WebsiteAnalysisTimeoutError)return NextResponse.json({error:e.message},{status:504});
  console.error('Owner import failed',e);
  const message=e instanceof Error?e.message:'Unknown import error';
  const safe=/Website|website|URL|domain|DNS|public|IPv4|HTTP|time.?out|redirect|photo|Photo|image|Image|JPG|PNG|WebP|File|PDF|DOCX|XLSX|readable|format|API key|large|exceed|size|network|compressed|Not enough/.test(message);
  return NextResponse.json({error:safe?message:'Unable to import business data. Check your OpenAI model configuration and try again.'},{status:422});
 }
}
async function stageImport(
 access:NonNullable<Awaited<ReturnType<typeof ownerBusiness>>>,
 params:{filename:string;text:string;truncated:boolean;photos:ImportPhoto[];website?:Awaited<ReturnType<typeof extractWebsite>>;websiteDeadline?:number}
){
 const {filename,text,truncated,photos,website,websiteDeadline}=params;
 const draft=await structureImport(access.business,text,undefined,undefined,photos,{websitePages:website?.businessPages,websiteDeadline});
 if(website){
  draft.websiteKnowledge=buildWebsiteKnowledge(website.businessPages,website.source);
  draft.products=matchWebsiteProducts(draft.products??[],website.productLinks,website.source,text,website.products);
  if(website.coverage)draft.websiteCoverage=website.coverage;
 }
 if(draft.websiteKnowledge?.length||draft.websiteFacts?.length||draft.products?.length){
  draft.questions=draft.questions.filter(question=>question.id!=='source:no-data');
 }
 if(!draft.services.length&&!draft.staff.length&&!draft.faqs.length&&!draft.business.description&&!draft.business.open_time&&!draft.business.open_days.length&&!draft.websiteKnowledge?.length&&!draft.websiteFacts?.length&&!draft.products?.length){
  return NextResponse.json({error:'No usable business data found. Upload a clearer source or a document containing services, FAQs or schedules.'},{status:422});
 }
 if(truncated)draft.warnings.push('Source was too long; only the first 42,000 characters were analyzed.');
 return stageDraft(access,draft,filename);
}
async function stageDraft(access:NonNullable<Awaited<ReturnType<typeof ownerBusiness>>>,draft:ImportDraft,filename:string){
 const questions=await detectConflicts(access.business,draft),sql=db();
 const rows=await sql`INSERT INTO import_jobs(business_id,owner_user_id,filename,status,draft,questions)
    SELECT id,${access.owner.id}::uuid,${filename},'review',${JSON.stringify(draft)}::jsonb,${JSON.stringify(questions)}::jsonb
    FROM (SELECT id FROM businesses WHERE id=${access.business.id}
      AND brain_revision=${access.business.brain_revision??0} FOR SHARE) current_business RETURNING id,revision`;
 if(!rows.length)return NextResponse.json({error:'Business information changed while this source was processed. Start a new import.'},{status:409});
 return NextResponse.json({revision:Number(rows[0].revision),status:'review',job_id:String(rows[0].id),filename,summary:summary(draft),questions,preview:draft,
  message:'Review and correct all details. Nothing is published until you approve this import.'},{headers:{'Cache-Control':'no-store'}});
}

export async function PATCH(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
 try{
  const body=await boundedJson(req,160_000),access=await ownerBusiness(String(body.slug||'')),jobId=String(body.job_id||'');
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  if(!uuid.test(jobId))return NextResponse.json({error:'Invalid import job.'},{status:400});
  const action=String(body.action||'answer');
  if(!['answer','chat','finish','edit'].includes(action))return NextResponse.json({error:'Invalid action.'},{status:400});
  const sql=db();const rows=await sql`SELECT id,revision,status,draft,questions,answers,owner_chat,filename FROM import_jobs
    WHERE id=${jobId} AND business_id=${access.business.id} AND owner_user_id=${access.owner.id} LIMIT 1`;
  if(!rows.length||rows[0].status!=='review')return NextResponse.json({error:'This import cannot be edited.'},{status:409});
  if(body.revision!==Number(rows[0].revision))return NextResponse.json({error:'The draft changed in another tab. Refresh and review it again.'},{status:409});
  const job=rows[0],answers:Record<string,string>={...(job.answers||{})},current=job.questions as ImportQuestion[];
  const chat:Array<{role:string;content:string}>=Array.isArray(job.owner_chat)?job.owner_chat:[];
  const {websiteKnowledge,websiteFacts,products,websiteCoverage,...businessDraft}=job.draft as ImportDraft;
  let draft:ImportDraft=businessDraft;
  if(action==='finish'&&body.confirmed!==true)return NextResponse.json({error:'Confirm that you reviewed these facts before publishing.'},{status:400});
  if(action==='edit'){draft=validateImport(body.draft);for(const key of Object.keys(answers))delete answers[key];}
  else if(action==='chat'){
   const message=typeof body.message==='string'?body.message.trim():'';
   if(message.length<2||message.length>1500)return NextResponse.json({error:'Reply must be 2-1500 characters.'},{status:400});
   if(await importedTooOften(access))return NextResponse.json({error:'Import AI limit reached (10 per hour).'}, {status:429});
   // A SINGLE free-form answer can apply to many services. The AI must preserve unknowns and never guess.
   draft=await structureImport(access.business,'',draft,{freeform_reply:message});
   chat.push({role:'owner',content:message});
   chat.push({role:'assistant',content:'I have updated the details you provided. Remaining questions are shown below.'});
  }else if(action==='finish'){
   // Skipping optional unknown fields does not authorize modifying existing conflicting records.
   draft={...draft,questions:[]};
   for(const q of current)if(q.kind==='conflict'&&!answers[q.id])answers[q.id]='keep';
   chat.push({role:'owner',content:'Save verified data; leave unknown details for later and keep existing conflicting settings.'});
  }else{
   const updates=body.answers&&typeof body.answers==='object'&&!Array.isArray(body.answers)?body.answers:{};
   for(const q of current){
    const input=updates[q.id];
    if(typeof input==='string'&&input.trim().length<=600){
     const value=input.trim();
     if(q.kind==='conflict'&&!['keep','update'].includes(value))continue;
     if(value)answers[q.id]=value;
    }
   }
   const clarifications=Object.fromEntries(current.filter(q=>q.kind==='clarify'&&answers[q.id]).map(q=>[q.id,answers[q.id]]));
   if(Object.keys(clarifications).length){
    if(await importedTooOften(access))return NextResponse.json({error:'Import AI limit reached.'},{status:429});
    draft=await structureImport(access.business,'',draft,clarifications);
    for(const key of Object.keys(clarifications))delete answers[key];
   }
  }
  Object.assign(draft,reviewedWebsiteFields(job.draft as ImportDraft,body));
  if(draft.websiteKnowledge?.length||draft.websiteFacts?.length||draft.products?.length)
   draft.questions=draft.questions.filter(question=>question.id!=='source:no-data');
  const refreshed=await detectConflicts(access.business,draft);
  const pending=refreshed.filter(q=>q.kind==='clarify'||(q.kind==='conflict'&&!['update','keep'].includes(answers[q.id]||'')));
  // Answers can be submitted incrementally; no dozens-of-questions requirement.
  if(pending.length||action!=='finish'){
   const saved=await sql`UPDATE import_jobs SET revision=revision+1,draft=${JSON.stringify(draft)}::jsonb,questions=${JSON.stringify(pending)}::jsonb,
     answers=${JSON.stringify(answers)}::jsonb,owner_chat=${JSON.stringify(chat.slice(-30))}::jsonb WHERE id=${jobId} AND business_id=${access.business.id} AND revision=${body.revision} AND status='review' RETURNING id`;
   if(!saved.length)return NextResponse.json({error:'Draft changed. Refresh before continuing.'},{status:409});
   return NextResponse.json({revision:body.revision+1,status:'review',job_id:jobId,filename:job.filename,summary:summary(draft),questions:pending,preview:draft,owner_chat:chat.slice(-30),
     message:`I've processed your response. ${pending.length} question(s) remain; you can answer naturally or save the non-conflicting details now.`});
  }
  // Publication is reached only by an explicit confirmed finish action.
  const claimed=await sql`UPDATE import_jobs SET revision=revision+1,status='applying',draft=${JSON.stringify(draft)}::jsonb,questions='[]'::jsonb,
    answers=${JSON.stringify(answers)}::jsonb,owner_chat=${JSON.stringify(chat.slice(-30))}::jsonb WHERE id=${jobId} AND business_id=${access.business.id} AND revision=${body.revision} AND status='review' RETURNING id`;
  if(!claimed.length)return NextResponse.json({error:'Import already processed.'},{status:409});
  try{
   const report=await applyImportedDraft(access.business,draft,answers,{id:jobId,ownerId:access.owner.id});
   return NextResponse.json({status:'applied',job_id:jobId,filename:job.filename,summary:summary(draft),report,coverage:draft.websiteCoverage,
      message:'Saved the supported details. Missing or variable service information remains informational and is not automatically bookable.'});
  }catch(e){await sql`UPDATE import_jobs SET status='failed',report=${JSON.stringify({error:'Import failed: check server logs; previous data was not intentionally reset.'})}::jsonb WHERE id=${jobId} AND business_id=${access.business.id} AND status='applying'`;throw e;}
 }catch(e){console.error('Import copilot failed',e);return NextResponse.json({error:'Import reply failed. Check database migration and AI configuration.'},{status:503});}
}
