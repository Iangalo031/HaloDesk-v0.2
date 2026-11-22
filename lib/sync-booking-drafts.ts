import {createHash} from 'node:crypto';
import {db,type Business} from './db';
import type {WebsiteBookingDrafts} from './business-sync-model';
import {structureImport} from './import-engine';
import {serviceDraftForBooking} from './import-draft';
import {catalogKey} from './preview-catalog';
import {websitePassages,type WebsiteKnowledgePage} from './website-knowledge';

type StoredBookingDrafts = WebsiteBookingDrafts & {fingerprint: string};
type Target = {id:string;business_id:string;website_url:string};

const serviceTopic=/\b(?:services?|serbisyo|servicios?|treatments?|appointments?|classes|bookings?)\b/i;
const serviceDetails=/\b(?:duration|booking fees?)\s*:|\b(?:book (?:an? |your )?(?:session|appointment|consultation)|\d+\s*(?:minutes?|hours?)\s+per service)\b/i;
const nonOfferPage=/\b(?:reviews?|testimonials?|shipping|returns?|policies|customer (?:service|support))\b/i;

function serviceText(knowledge:WebsiteKnowledgePage[],hasCatalog:boolean){
  const relevant=knowledge.filter(page=>
    !nonOfferPage.test(page.title)&&
    (serviceTopic.test(page.title+' '+new URL(page.url).pathname.replace(/[-_/]+/g,' '))||serviceDetails.test(page.text)));
  if(!relevant.length&&hasCatalog)return '';
  return websitePassages(relevant.length?relevant:knowledge,'services prices duration booking appointments',[],15_000)
    .map(page=>page.title+'\n'+page.text).join('\n\n');
}

export async function prepareSyncBookingDrafts(job:Target,token:string,knowledge:WebsiteKnowledgePage[],deadline:number):Promise<StoredBookingDrafts|null>{
  if(!knowledge.length)return null;
  const [current]=await db()`SELECT b.id,b.name,b.category,b.ai_tier,r.product_count,(
      SELECT booking_drafts FROM business_sync_runs past
      WHERE past.business_id=r.business_id AND past.website_url=r.website_url AND past.source='website' AND past.status='published'
      ORDER BY past.published_at DESC,past.id DESC LIMIT 1
    ) AS previous
    FROM business_sync_runs r JOIN businesses b ON b.id=r.business_id AND b.active
    WHERE r.id=${job.id} AND r.business_id=${job.business_id} AND r.website_url=${job.website_url}
      AND r.status='running' AND r.worker_token=${token}`;
  if(!current)return null;
  const text=serviceText(knowledge,Number(current.product_count)>0);
  if(!text)return null;
  const business=current as Pick<Business,'id'|'name'|'category'|'ai_tier'>;
  const fingerprint=createHash('sha256').update(JSON.stringify([business.name,business.category,text])).digest('hex');
  const previous=current.previous as StoredBookingDrafts|null;
  if(previous?.status==='ready'&&previous.fingerprint===fingerprint)return previous;
  const unavailable:StoredBookingDrafts={status:'unavailable',fingerprint,suggestions:[]};
  if(!process.env.OPENAI_API_KEY)return unavailable;
  try{
    const {services}=await structureImport(business,text,undefined,undefined,[],{
      servicesOnly:true,websiteDeadline:Math.min(performance.now()+18_000,deadline-2_000),
    });
    const source=' '+catalogKey(text)+' ',seen=new Set<string>();
    const suggestions=services.filter(service=>{
      const name=catalogKey(service.name);
      if(!name||seen.has(name)||!source.includes(' '+name+' '))return false;
      seen.add(name);
      return true;
    }).slice(0,12).map(serviceDraftForBooking);
    return {status:'ready',fingerprint,suggestions};
  }catch(error){
    console.warn('[HaloDesk website sync] Service analysis unavailable.',{type:error instanceof Error?error.name:'unknown'});
    return unavailable;
  }
}
