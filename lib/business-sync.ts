import {db} from './db';
import {catalogKey, productUrlKey, websiteSource} from './preview-catalog';
import type {WebsiteBusinessFact} from './website-business';
import {syncedGalleryPageLimit,type WebsiteKnowledgePage} from './website-knowledge';
import type {SyncObservation} from './business-sync-crawl';
import {syncReviewPageSize,type SyncFrequency,type SyncProduct,type SyncState,type WebsiteBookingDrafts} from './business-sync-model';
import {serviceDraftForBooking,validateImport} from './import-draft';
import {catalogColorVersion,colorSearchText,productColors,requestedColorFamilies} from './catalog-colors';
import type {CatalogSnapshot} from './conversation-answer';
import {productMediaIntegrity} from './product-media-integrity';
import {normalizeGalleryPhotos,type GalleryCard} from './product-media';

export const businessSyncEnabled = () => process.env.HALODESK_BUSINESS_SYNC_ENABLED === 'true';
const busyStatuses = ['queued', 'running', 'review'];

type StoredProduct = {product_key: string; name_key: string; confidence: number; product: SyncProduct};

export function syncProductRows(observations: SyncObservation[]) {
  const rows = new Map<string, StoredProduct>();
  for (const {product, confidence} of observations) {
    const url = websiteSource(product.url);
    const nameKey = catalogKey(product.name);
    if (!url || !nameKey) continue;
    const key = url.hostname.replace(/^www\./i, '') + productUrlKey(url.href, url);
    const data = {...product};
    // Empty optional values in a detail page should not hide a verified listing value.
    const sparse = Object.fromEntries(Object.entries(data).filter(([field,value]) =>
      !['category','description','variants'].includes(field) || (typeof value === 'string' ? !!value : Array.isArray(value) && value.length > 0)
    )) as SyncProduct;
    const previous = rows.get(key);
    if (previous?.name_key === nameKey) {
      const merged = confidence >= previous.confidence ? {...previous.product,...sparse} : {...sparse,...previous.product};
      rows.set(key,{product_key:key,name_key:nameKey,confidence:Math.max(confidence,previous.confidence),product:merged});
    } else if (!previous || confidence > previous.confidence) {
      rows.set(key,{product_key:key,name_key:nameKey,confidence,product:sparse});
    }
  }
  return [...rows.values()];
}

export async function configureSync(businessId: string, url: string, frequency: SyncFrequency) {
  const [row] = await db()`SELECT halodesk_sync_configure(${businessId}::uuid,${url},${frequency}) AS saved`;
  return row.saved === true;
}

export async function queueWebsiteSync(businessId: string, scheduled = false): Promise<string | null> {
  const [row] = await db()`SELECT halodesk_sync_queue(${businessId}::uuid,${scheduled}) AS id`;
  return row.id ?? null;
}

export async function stageSyncCsv(businessId: string, products: SyncProduct[]): Promise<string | null> {
  const payload = syncProductRows(products.map(product=>{
    const entries=productColors(product);
    return {product:{...product,catalogColors:{version:catalogColorVersion,entries,search:colorSearchText(entries)}},confidence:3};
  }));
  if (!payload.length) return null;
  const [row] = await db()`WITH job AS (
      INSERT INTO business_sync_runs(business_id,source,status,product_count,finished_at)
      VALUES(${businessId},'csv','review',${payload.length},now())
      ON CONFLICT DO NOTHING RETURNING business_id,id
    ), saved AS (
      INSERT INTO business_sync_products(business_id,run_id,product_key,name_key,confidence,product)
      SELECT job.business_id,job.id,item.product_key,item.name_key,item.confidence,item.product
      FROM job CROSS JOIN jsonb_to_recordset(${JSON.stringify(payload)}::jsonb)
        AS item(product_key text,name_key text,confidence int,product jsonb)
    )
    SELECT id FROM job`;
  if(row?.id)await db()`UPDATE business_sync_runs SET media=halodesk_catalog_media(business_id,id)
    WHERE business_id=${businessId} AND id=${row.id} AND status='review'`;
  return row?.id ?? null;
}

export async function reviewSync(businessId: string, runId: string, publish: boolean, worker?: string) {
  const [row] = await db()`SELECT halodesk_sync_review(${businessId}::uuid,${runId}::uuid,${publish},${worker??null}::uuid) AS saved`;
  return row.saved === true;
}

function normalizeProducts(value: unknown): SyncProduct[] {
  return Array.isArray(value) ? value.map(product=>productMediaIntegrity({category:'',description:'',...product})) : [];
}

function normalizeSyncGalleries(value:unknown):GalleryCard[] {
  if(!Array.isArray(value))return [];
  return value.flatMap(entry=>{
    const url=websiteSource(entry?.url),photos=normalizeGalleryPhotos(entry?.photos);
    if(!url||!photos.length)return [];
    const name=typeof entry.name==='string'?entry.name.split('|',1)[0].trim().slice(0,90):'';
    return [{url:url.href,name:name||'Work samples',photos}];
  }).slice(0,syncedGalleryPageLimit);
}

function bookingDraftReport(value:unknown):WebsiteBookingDrafts|null {
  if(!value||typeof value!=='object')return null;
  const {status,suggestions}=value as Partial<WebsiteBookingDrafts>;
  if(status!=='ready'&&status!=='unavailable')return null;
  return {status,suggestions:status==='ready'?validateImport({services:suggestions}).services.slice(0,12).map(serviceDraftForBooking):[]};
}

export async function readPublishedBookingDrafts(businessId:string) {
  const [row]=await db()`WITH site AS (
    SELECT booking_drafts FROM business_sync_runs WHERE business_id=${businessId} AND source='website' AND status='published'
    ORDER BY published_at DESC,id DESC LIMIT 1
  )
  SELECT CASE WHEN EXISTS(SELECT 1 FROM site) THEN (SELECT booking_drafts FROM site)
    ELSE (SELECT jsonb_build_object('status','ready','suggestions',draft->'services') FROM import_jobs
      WHERE business_id=${businessId} AND status='applied' AND jsonb_typeof(draft->'websiteKnowledge')='array'
      ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1)
    END AS booking`;
  return bookingDraftReport(row?.booking);
}

export async function readPublishedGalleryPages(businessId:string) {
  const [row]=await db()`WITH source AS (
    SELECT coalesce(
      (SELECT knowledge FROM business_sync_runs WHERE ${businessSyncEnabled()} AND business_id=${businessId}
        AND source='website' AND status='published' ORDER BY published_at DESC,id DESC LIMIT 1),
      (SELECT draft->'websiteKnowledge' FROM import_jobs WHERE business_id=${businessId} AND status='applied'
        AND jsonb_typeof(draft->'websiteKnowledge')='array' ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1),
      '[]'::jsonb
    ) AS pages
  ) SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('url',page->'url','title',page->'title',
    'galleryPhotos',page->'galleryPhotos'))),'[]'::jsonb) AS pages FROM source CROSS JOIN LATERAL jsonb_array_elements(source.pages) AS p(page)`;
  return row.pages as Pick<WebsiteKnowledgePage,'url'|'title'|'galleryPhotos'>[];
}

export async function syncState(businessId: string, reviewPage = 1): Promise<SyncState> {
  const [row] = await db()`WITH newest AS (
    SELECT * FROM business_sync_runs WHERE business_id=${businessId}
    ORDER BY (status IN ('queued','running','review')) DESC,created_at DESC,id DESC LIMIT 1
  ), site AS (
    SELECT published_at,knowledge,booking_drafts FROM business_sync_runs WHERE business_id=${businessId} AND source='website' AND status='published'
    ORDER BY published_at DESC,id DESC LIMIT 1
  ), catalog AS (
    SELECT id,published_at,product_count,limited,media,(unavailable>0) AS incomplete FROM business_sync_runs
    WHERE business_id=${businessId} AND catalog_live
  ), gallery_pages AS (
    SELECT 'published' AS stage,value AS page,position FROM site
      CROSS JOIN LATERAL jsonb_array_elements(site.knowledge) WITH ORDINALITY AS items(value,position)
      WHERE jsonb_typeof(value->'galleryPhotos')='array'
    UNION ALL
    SELECT 'review' AS stage,value AS page,position FROM newest
      CROSS JOIN LATERAL jsonb_array_elements(newest.knowledge) WITH ORDINALITY AS items(value,position)
      WHERE newest.status='review' AND jsonb_typeof(value->'galleryPhotos')='array'
  ), gallery_previews AS (
    SELECT stage,jsonb_agg(jsonb_build_object('url',page->>'url','name',page->>'title','photos',page->'galleryPhotos')
      ORDER BY position) AS galleries
    FROM gallery_pages GROUP BY stage
  )
  SELECT
    (SELECT jsonb_build_object('website_url',website_url,'frequency',frequency,'next_run_at',next_run_at,
        'approved',approved_url IS NOT DISTINCT FROM website_url)
       FROM business_sync_settings WHERE business_id=${businessId}) AS settings,
    (SELECT to_jsonb(newest)-ARRAY['business_id','website_url','knowledge','facts','worker_token','catalog_live','booking_drafts']::text[] FROM newest) AS run,
    (SELECT published_at FROM site) AS website_at,
    (SELECT published_at FROM catalog) AS catalog_at,
    coalesce((SELECT product_count FROM catalog),0) AS product_count,
    coalesce((SELECT limited OR incomplete FROM catalog),false) AS limited,
    (SELECT media FROM catalog) AS published_media,
    (SELECT galleries FROM gallery_previews WHERE stage='published') AS published_galleries,
    (SELECT galleries FROM gallery_previews WHERE stage='review') AS review_galleries,
    (SELECT booking_drafts FROM site) AS published_booking,
    (SELECT booking_drafts FROM newest WHERE status='review') AS review_booking,
    (SELECT coalesce(jsonb_agg(entries.product ORDER BY entries.name_key,entries.product_key),'[]'::jsonb) FROM (
      SELECT halodesk_catalog_compact(p.product) AS product,p.name_key,p.product_key FROM newest j JOIN business_sync_products p
        ON p.run_id=j.id AND p.business_id=j.business_id
      WHERE j.status='review' ORDER BY p.name_key,p.product_key LIMIT ${syncReviewPageSize} OFFSET ${(reviewPage-1)*syncReviewPageSize}
    ) entries) AS review_products,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('url',page->>'url','title',page->>'title','excerpt',left(page->>'text',500))),'[]'::jsonb)
      FROM newest j CROSS JOIN LATERAL jsonb_array_elements(j.knowledge) page WHERE j.status='review') AS review_pages`;
  const {settings,run,website_at,catalog_at,product_count,limited} = row;
  return {
    settings,run,
    published:{website_at,catalog_at,product_count:Number(product_count),limited,media:row.published_media,
      galleries:normalizeSyncGalleries(row.published_galleries),booking:bookingDraftReport(row.published_booking)},
    review: run?.status === 'review' ? {products:normalizeProducts(row.review_products),pages:row.review_pages,
      galleries:normalizeSyncGalleries(row.review_galleries),booking:bookingDraftReport(row.review_booking)} : null,
    local_worker: process.env.NODE_ENV !== 'production' && !syncDispatchConfigured(),
  };
}

export async function syncBusy(businessId: string) {
  const [row] = await db()`SELECT EXISTS(SELECT 1 FROM business_sync_runs WHERE business_id=${businessId} AND status=ANY(${busyStatuses}::text[])) AS busy`;
  return row.busy === true;
}

const searchStopwords = new Set(
  'may meron ano anong mga ang yung ito iyan yan alin naman ako ko mo ka kayo nyo ninyo akin sakin sa ng na ba po at o din rin please do you your what which where is are have can could for with of the and or see show patingin pakita ipakita asan gusto makita picture pictures photo photos image images item items product products size color kulay'.split(' ')
);
function catalogTerms(value: string) {
  const normalized = catalogKey(value).replace(/\bone piece\b/g,'one piece bodysuit');
  const terms = [...new Set(normalized.split(' ').filter(term => term && !searchStopwords.has(term) && term.length <= 65))].slice(0,18);
  return terms.map(term=>term.length>=3?term+':*':term).join(' | ');
}

export async function readSyncedBusinessData(businessId: string, question: string, history: {role:string;content:string}[]) {
  if (!businessSyncEnabled()) return null;
  const asked = catalogKey(question);
  const recent = history.filter(turn=>turn.role==='assistant').slice(-2).reverse().map(turn=>turn.content.slice(0,1_500)).join(' ');
  const query = catalogTerms(question), recentQuery = catalogTerms(recent);
  const wanted=requestedColorFamilies(question);
  const colorQuery=[...new Set(wanted.flatMap(family=>family==='blue'?['blue','navy']:[family]))]
    .map(family=>family.replaceAll('_','')).join(' | ');
  const [row] = await db()`WITH site AS (
      SELECT knowledge,facts FROM business_sync_runs WHERE business_id=${businessId} AND source='website' AND status='published'
      ORDER BY published_at DESC,id DESC LIMIT 1
    ), catalog AS (
      SELECT id,product_count,published_at,(limited OR unavailable>0) AS limited FROM business_sync_runs
      WHERE business_id=${businessId} AND catalog_live
    ), words AS (
      SELECT to_tsquery('simple',nullif(${query},'')) AS asked,to_tsquery('simple',nullif(${recentQuery},'')) AS recent,
        to_tsquery('simple',nullif(${colorQuery},'')) AS colors
    ), color_coverage AS (
      SELECT coalesce(bool_and(coalesce(p.product->'catalogColors'->>'version'=${catalogColorVersion},false)),false) AS indexed,
        count(*) FILTER(WHERE p.color_search @@ words.colors) AS matching,
        count(*) FILTER(WHERE jsonb_array_length(coalesce(p.product->'catalogColors'->'entries','[]'::jsonb))=0 OR EXISTS(
          SELECT 1 FROM jsonb_array_elements(coalesce(p.product->'catalogColors'->'entries','[]'::jsonb)) entry
          WHERE entry->>'basis'='unknown')) AS unresolved
      FROM catalog c JOIN business_sync_products p ON p.run_id=c.id AND p.business_id=${businessId} CROSS JOIN words
    ), matches AS (
      SELECT halodesk_catalog_compact(p.product) AS product,p.name_key,p.product_key,
        CASE WHEN strpos(' ' || ${asked} || ' ',' ' || p.name_key || ' ')>0 THEN 20 ELSE 0 END +
        CASE WHEN p.color_search @@ words.colors THEN 12 ELSE 0 END +
        coalesce(ts_rank(p.search_document,words.asked)*8,0) + coalesce(ts_rank(p.search_document,words.recent),0) AS score
      FROM catalog c JOIN business_sync_products p ON p.run_id=c.id AND p.business_id=${businessId}
      CROSS JOIN words
      WHERE p.search_document @@ words.asked OR p.search_document @@ words.recent OR p.color_search @@ words.colors
      ORDER BY score DESC,p.name_key,p.product_key LIMIT 16
    ), samples AS (
      SELECT halodesk_catalog_compact(p.product) AS product,p.name_key,p.product_key
      FROM catalog c JOIN business_sync_products p ON p.run_id=c.id AND p.business_id=${businessId}
      WHERE NOT EXISTS(SELECT 1 FROM matches)
      ORDER BY p.name_key,p.product_key LIMIT 8
    )
    SELECT (SELECT knowledge FROM site) AS knowledge,(SELECT facts FROM site) AS facts,
      (SELECT (to_jsonb(catalog)-'id') || jsonb_build_object('color_indexed',coverage.indexed,
        'color_match_count',CASE WHEN ${colorQuery}<>'' AND coverage.indexed THEN coverage.matching END,
        'unknown_color_products',CASE WHEN coverage.indexed THEN coverage.unresolved END)
        FROM catalog CROSS JOIN color_coverage coverage) AS catalog,
      coalesce((SELECT jsonb_agg(product ORDER BY score DESC,name_key,product_key) FROM matches),
        (SELECT jsonb_agg(product ORDER BY name_key,product_key) FROM samples),'[]'::jsonb) AS products`.catch((error:unknown)=>{
    if (error && typeof error==='object' && 'code' in error && error.code==='42P01') return [];
    throw error;
  });
  if (!row) return null;
  return {
    knowledge:row.knowledge as WebsiteKnowledgePage[] | null,
    facts:row.facts as WebsiteBusinessFact[] | null,
    catalog:row.catalog as CatalogSnapshot | null,
    products:normalizeProducts(row.products),
  };
}

function dispatchUrl() {
  try {
    const url = new URL(process.env.HALODESK_BASE_URL || process.env.URL || '');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    return new URL('/.netlify/functions/business-sync',url);
  } catch {
    return null;
  }
}

export function syncDispatchConfigured() {
  return !['development','test'].includes(process.env.NODE_ENV) &&
    !!dispatchUrl() && (process.env.REMINDER_CRON_SECRET?.length ?? 0) >= 32;
}

export async function dispatchBusinessSync() {
  if (!businessSyncEnabled() || !syncDispatchConfigured()) return false;
  try {
    const response = await fetch(dispatchUrl()!,{method:'POST',headers:{Authorization:`Bearer ${process.env.REMINDER_CRON_SECRET}`},
      redirect:'error',signal:AbortSignal.timeout(4_000)});
    return response.status === 202;
  } catch {
    return false;
  }
}
