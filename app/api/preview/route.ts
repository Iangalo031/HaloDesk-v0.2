import {NextResponse} from 'next/server';
import {randomBytes} from 'node:crypto';
import {db,type Business} from '@/lib/db';
import {extractWebsite,type WebsiteCoverage} from '@/lib/website-extract';
import {extractUpload} from '@/lib/file-extract';
import {preparePhotos} from '@/lib/photo-extract';
import {structureImport,validateImport,WEBSITE_ANALYSIS_BUDGET_MS,WebsiteAnalysisTimeoutError} from '@/lib/import-engine';
import {boundedRequest,boundedJson,hashToken,rateLimit,requireSameOrigin,sourceKey,RequestError} from '@/lib/request-security';
import {getPreview,publicPreview,PREVIEW_COOKIE} from '@/lib/preview-session';
import {apiError,noStore} from '@/lib/api-errors';
import {previewOwner,reserveGuestWebsiteImport,reserveOwnerPreview} from '@/lib/owner-preview';
import {ownerPreviewTestEnabled,previewConfiguration} from '@/lib/preview-config';
import {matchWebsiteProducts,type PreviewDraft,type WebsiteLink,type WebsiteProductObservation} from '@/lib/preview-catalog';
import {readWebsiteBusinessFacts,type WebsiteBusinessPage} from '@/lib/website-business';
import {buildWebsiteKnowledge} from '@/lib/website-knowledge';
import {reviewedWebsiteFields} from '@/lib/website-review';
import {isReceptionistProfile, suggestReceptionistProfile} from '@/lib/receptionist-style';
import {validateWebsiteScanUrl,FacebookConnectionRequiredError} from '@/lib/website-safety';
import {WebsiteReadError} from '@/lib/website-errors';

function scanErrorCode(error: unknown) {
 if (error instanceof FacebookConnectionRequiredError) return 'FACEBOOK_CONNECTION_REQUIRED';
 if (error instanceof WebsiteReadError && error.code === 'MARKETPLACE_CATALOG_REQUIRED') return error.code;
 return 'WEBSITE_UNAVAILABLE';
}
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
function configured(isWebsite:boolean){
 const config=previewConfiguration();
 if(!config.enabled&&!config.ownerEnabled&&!(isWebsite&&config.guestWebsiteEnabled)){
  const feature=config.guestWebsiteEnabled?'file analysis':'website and file analysis';
  throw new RequestError(`Live ${feature} is turned off for this installation. The site owner needs to enable it. You can still try the labeled example demo.`,503,'PREVIEW_DISABLED');
 }
 if(!config.ready)throw new RequestError('Live website and file analysis needs server setup. Please contact the site owner or try the labeled example demo.',503,'PREVIEW_NOT_CONFIGURED');
 return config;
}
export async function GET(req:Request){try{return NextResponse.json(publicPreview(await getPreview(req)),{headers:noStore});}catch(e){return apiError(e);}}
export async function POST(req:Request){
 const websiteDeadline=performance.now()+WEBSITE_ANALYSIS_BUDGET_MS;
 try{
  requireSameOrigin(req);
  const isJson=(req.headers.get('content-type')||'').startsWith('application/json');
  let websiteUrl='',testRequested=false;
  // Validate unsupported sources without touching a database, AI, or the website.
  // Facebook must explain its separate access requirement even before server setup.
  if(isJson){
   const body=await boundedJson(req,8_000);
   if(body.consent!==true||typeof body.url!=='string')throw new RequestError('Confirm that you may submit this business information for AI analysis.');
   testRequested=body.test_mode===true;
   try{websiteUrl=validateWebsiteScanUrl(body.url).toString();}catch(e){throw new RequestError(e instanceof Error?e.message:'Website cannot be read. Upload a document instead.',422,scanErrorCode(e));}
  }
  const config=configured(isJson);
  if(testRequested&&!ownerPreviewTestEnabled())
   throw new RequestError('Owner test mode is turned off on this deployment.',403,'PREVIEW_TEST_DISABLED');
  const guestWebsite=isJson&&config.guestWebsiteEnabled;
  const owner=config.ownerEnabled?await previewOwner(guestWebsite&&!testRequested):null;
  const source=owner?'owner:'+owner.id:sourceKey(req);
  await rateLimit('preview-source:'+source,5,3600,{
   message:owner?'This owner account has reached its hourly preview scan limit.':'This connection has reached its hourly preview scan limit.',
   code:guestWebsite&&config.ownerEnabled&&!owner?'PREVIEW_GUEST_SCAN_LIMIT':undefined,
  });
  await rateLimit('preview-global',Number(process.env.HALODESK_PREVIEW_HOURLY_LIMIT)||30,3600,{
   message:'The site has reached its hourly preview scan allowance.',
  });
  let text='',photos:Awaited<ReturnType<typeof preparePhotos>>=[],sources:string[]=[],productLinks:WebsiteLink[]=[],products:WebsiteProductObservation[]=[],businessPages:WebsiteBusinessPage[]=[],truncated=false;
  let websiteCoverage:WebsiteCoverage|undefined;
  if(isJson){
   try{const result=await extractWebsite(websiteUrl,{includeCatalog:true});text=result.text;sources=result.pages;productLinks=result.productLinks??[];products=result.products??[];businessPages=result.businessPages??[];truncated=result.truncated;websiteCoverage=result.coverage;}catch(e){throw new RequestError(e instanceof Error?e.message:'Website cannot be read. Upload a document instead.',422,scanErrorCode(e));}
  }else{
   if(!(req.headers.get('content-type')||'').includes('multipart/form-data'))throw new RequestError('Choose a supported file.',415);
   const request=await boundedRequest(req,6_000_000);
   const form=await request.formData();if(form.get('consent')!=='true')throw new RequestError('Confirm that you may submit these files for AI analysis.');
   const files=form.getAll('files').filter((v):v is File=>v instanceof File);
   if(!files.length||files.length>3)throw new RequestError('Choose one document or up to three images.');
   sources=files.map(f=>f.name.slice(0,150));
   try{
    const images=files.filter(f=>/\.(png|jpe?g|webp)$/i.test(f.name));
    if(images.length){if(images.length!==files.length)throw new Error('Upload images together or one document at a time.');photos=await preparePhotos(files);}
    else{if(files.length!==1)throw new Error('Choose one document at a time.');const result=await extractUpload(files[0]);text=result.text;truncated=result.truncated;}
   }catch(e){throw new RequestError(e instanceof Error?e.message:'File cannot be read.',422,'FILE_UNREADABLE');}
  }
  const business={name:'Business being reviewed',category:'Unknown; use source only',ai_tier:'default'} as Business;
  if(owner)await reserveOwnerPreview(owner.id,'import');
  else if(guestWebsite)await reserveGuestWebsiteImport(req,config.ownerEnabled);
  const knowledge=isJson?buildWebsiteKnowledge(businessPages,sources[0]):[];
  let draft:PreviewDraft;
  let partialWebsiteAnalysis=false;
  try{
   draft=await structureImport(business,text,undefined,undefined,photos,isJson?{websitePages:businessPages,websiteDeadline}:undefined);
  }catch(error){
   if(!(error instanceof WebsiteAnalysisTimeoutError))throw error;
   if(!knowledge.length)throw new RequestError(error.message,504,'PREVIEW_TIMEOUT');
   // The completed crawl is still usable after the visitor reviews its sources.
   console.warn('HaloDesk website preview: AI extraction timed out; returning scanned pages for review.');
   partialWebsiteAnalysis=true;
   draft=validateImport({});
   draft.websiteFacts=readWebsiteBusinessFacts(businessPages,[]);
   draft.warnings.push('AI extraction took too long. Review the pages and details we could read before trying the chatbot.');
  }
  if(isJson){
   draft.products=matchWebsiteProducts(draft.products??[],productLinks,sources[0],text,products);
   if(websiteCoverage)draft.websiteCoverage=websiteCoverage;
   if(knowledge.length)draft.websiteKnowledge=knowledge;
   if(draft.products.length||knowledge.length)draft.questions=draft.questions.filter(question=>question.id!=='source:no-data');
  }
  if(!draft.business.description&&!draft.services.length&&!draft.products?.length&&!draft.websiteFacts?.length&&!draft.websiteKnowledge?.length&&!draft.faqs.length&&!draft.staff.length&&!draft.business.open_time)
   throw new RequestError('No readable business information was found. Upload a menu, business document or clear screenshot instead.',422,'NO_BUSINESS_DATA');
  if(truncated)draft.warnings.push('This source was truncated. Review the original for omitted details.');
  draft.warnings.push('AI extraction can make mistakes. Verify every fact against your source. Unknown details stay unknown.');
  const token=randomBytes(32).toString('hex'),sql=db();
  // Expired anonymous data is never served, and is removed in bounded batches.
  await sql`DELETE FROM preview_sessions WHERE id IN (SELECT id FROM preview_sessions WHERE expires_at<now() LIMIT 100)`;
  const draftJson=JSON.stringify(draft),sourceJson=JSON.stringify(sources),excerpt=text.slice(0,42000),tokenHash=hashToken(token);
  const rows=owner
   ? await sql`INSERT INTO preview_sessions(token_hash,draft,sources,excerpt,owner_user_id)
      VALUES(${tokenHash},${draftJson}::jsonb,${sourceJson}::jsonb,${excerpt},${owner.id})
      RETURNING id,draft,sources,excerpt,reviewed,revision,expires_at`
   : await sql`INSERT INTO preview_sessions(token_hash,draft,sources,excerpt)
      VALUES(${tokenHash},${draftJson}::jsonb,${sourceJson}::jsonb,${excerpt})
      RETURNING id,draft,sources,excerpt,reviewed,revision,expires_at`;
  const response=NextResponse.json({
   ...publicPreview({...rows[0],owner_user_id:owner?.id} as any),
   ...(partialWebsiteAnalysis?{partial_website_analysis:true}:{}),
  },{headers:noStore});
  response.cookies.set(PREVIEW_COOKIE,token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:3600});
  return response;
 }catch(e){return apiError(e);}
}
export async function PATCH(req:Request){
 try{
  requireSameOrigin(req);const session=await getPreview(req),body=await boundedJson(req,160_000);
  if(body.reviewed!==true||body.revision!==session.revision)throw new RequestError('Confirm your review of the latest draft.',409);
  const draft:PreviewDraft={...validateImport(body.draft),...reviewedWebsiteFields(session.draft,body)},sql=db();
  if(body.receptionist_profile !== undefined && !isReceptionistProfile(body.receptionist_profile))
   throw new RequestError('Choose a valid receptionist category.');
  draft.receptionistProfile = body.receptionist_profile ?? session.draft.receptionistProfile ?? suggestReceptionistProfile(draft);
  if(draft.products?.length||draft.websiteFacts?.length||draft.websiteKnowledge?.length)
   draft.questions=draft.questions.filter(q=>q.id!=='source:no-data');
  const rows=await sql`UPDATE preview_sessions SET draft=${JSON.stringify(draft)}::jsonb,reviewed=true,revision=revision+1,messages='[]'::jsonb
   WHERE id=${session.id} AND revision=${session.revision} AND expires_at>now() AND (busy_until IS NULL OR busy_until<now())
   RETURNING id,draft,sources,excerpt,reviewed,revision,expires_at`;
  if(!rows.length)throw new RequestError('The preview changed or is answering a message. Please try again.',409);
  return NextResponse.json(publicPreview({...rows[0],owner_user_id:session.owner_user_id,facebook_page_id:session.facebook_page_id,workspace_business_id:session.workspace_business_id} as any),{headers:noStore});
 }catch(e){return apiError(e);}
}
export async function DELETE(req:Request){try{requireSameOrigin(req);const s=await getPreview(req);const sql=db();await sql`DELETE FROM preview_sessions WHERE id=${s.id}`;
 const response=NextResponse.json({ok:true},{headers:noStore});response.cookies.delete(PREVIEW_COOKIE);return response;
}catch(e){return apiError(e);}}
