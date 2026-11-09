import {db} from './db';
import type {SyncMediaReport} from './business-sync-model';
import type {WebsiteBusinessFact} from './website-business';
import type {PreviewProduct} from './preview-catalog';
import {productMediaIntegrity} from './product-media-integrity';
import {catalogKey} from './preview-catalog';

export type BrainSummary={products:number;services:number;answers:number;pages:number;pending:number;suggestions:number;channels:number;
  publishedAt:string|null;website:string|null;partial:boolean;media:SyncMediaReport|null;facts:WebsiteBusinessFact[];
  pendingImports:number;pendingSync:number;sourcePages:{url:string;title:string}[]};

export async function readBrainSummary(business:string,ownerId:string):Promise<BrainSummary> {
  const [row]=await db()`WITH catalog AS (SELECT product_count,published_at,limited,unavailable,media FROM business_sync_runs
      WHERE business_id=${business} AND catalog_live LIMIT 1),
    site AS (SELECT knowledge,facts,published_at FROM business_sync_runs WHERE business_id=${business} AND source='website' AND status='published'
      ORDER BY published_at DESC,id DESC LIMIT 1),
    imported AS (SELECT draft,applied_at FROM import_jobs WHERE business_id=${business} AND status='applied'
      AND (jsonb_typeof(draft->'websiteKnowledge')='array' OR jsonb_typeof(draft->'products')='array' OR jsonb_typeof(draft->'websiteFacts')='array')
      ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1)
    SELECT coalesce((SELECT product_count FROM catalog),(SELECT jsonb_array_length(coalesce(draft->'products','[]'::jsonb)) FROM imported),0)::int AS products,
      ((SELECT count(*) FROM services WHERE business_id=${business} AND active=true)+
       (SELECT count(*) FROM service_import_notes WHERE business_id=${business}))::int AS services,
      (SELECT count(*)::int FROM business_faqs WHERE business_id=${business}) AS answers,
      jsonb_array_length(coalesce((SELECT knowledge FROM site),(SELECT draft->'websiteKnowledge' FROM imported),'[]'::jsonb)) AS pages,
      ((SELECT count(*) FROM import_jobs WHERE business_id=${business} AND owner_user_id=${ownerId} AND status='review')+
       (SELECT count(*) FROM business_sync_runs WHERE business_id=${business} AND status='review'))::int AS pending,
      (SELECT count(*)::int FROM import_jobs WHERE business_id=${business} AND owner_user_id=${ownerId} AND status='review') AS pending_imports,
      (SELECT count(*)::int FROM business_sync_runs WHERE business_id=${business} AND status='review') AS pending_sync,
      (SELECT count(*)::int FROM learning_candidates WHERE business_id=${business} AND status NOT IN ('approved','rejected')) AS suggestions,
      (SELECT count(*)::int FROM business_channels WHERE business_id=${business} AND expires_at>now() AND subscribed=true) AS channels,
      coalesce((SELECT published_at FROM catalog),(SELECT published_at FROM site),(SELECT applied_at FROM imported)) AS published_at,
      (SELECT website_url FROM business_sync_settings WHERE business_id=${business}) AS website,
      coalesce((SELECT limited OR unavailable>0 FROM catalog),false) AS partial,
      (SELECT media FROM catalog) AS media,
      coalesce((SELECT jsonb_agg(jsonb_build_object('url',page->>'url','title',page->>'title'))
        FROM jsonb_array_elements(coalesce((SELECT knowledge FROM site),(SELECT draft->'websiteKnowledge' FROM imported),'[]'::jsonb)) page),'[]'::jsonb) AS source_pages,
      coalesce((SELECT jsonb_agg(fact) FROM jsonb_array_elements(coalesce((SELECT facts FROM site),
        (SELECT draft->'websiteFacts' FROM imported),'[]'::jsonb)) fact
        WHERE fact->>'kind' IN ('phone','email','contact_name','owner','founder')),'[]'::jsonb) AS facts`;
  return {products:Number(row.products),services:Number(row.services),answers:Number(row.answers),pages:Number(row.pages),pending:Number(row.pending),
    suggestions:Number(row.suggestions),channels:Number(row.channels),publishedAt:row.published_at,website:row.website,
    partial:row.partial,media:row.media,facts:row.facts,pendingImports:Number(row.pending_imports),pendingSync:Number(row.pending_sync),sourcePages:row.source_pages};
}

export async function readBrainCatalog(business:string,page=1,question='') {
  const term=catalogKey(question),skip=(page-1)*20;
  const [row]=await db()`WITH catalog AS (SELECT id,limited,unavailable,published_at FROM business_sync_runs WHERE business_id=${business} AND catalog_live LIMIT 1),
    imported AS (SELECT draft,applied_at FROM import_jobs WHERE business_id=${business} AND status='applied'
      AND (jsonb_typeof(draft->'websiteKnowledge')='array' OR jsonb_typeof(draft->'products')='array' OR jsonb_typeof(draft->'websiteFacts')='array')
      ORDER BY applied_at DESC NULLS LAST,created_at DESC,id DESC LIMIT 1),
    products AS (
      SELECT p.product,p.name_key AS name FROM business_sync_products p JOIN catalog c ON c.id=p.run_id
        WHERE p.business_id=${business}
      UNION ALL SELECT p AS product,lower(regexp_replace(p->>'name','[^[:alnum:]]+',' ','g')) AS name FROM imported i
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(i.draft->'products','[]'::jsonb)) p WHERE NOT EXISTS(SELECT 1 FROM catalog)
    ), matches AS (SELECT product,name FROM products WHERE ${term}='' OR strpos(name,${term})>0),
    entries AS (SELECT halodesk_catalog_compact(product) AS product,name FROM matches ORDER BY name,product->>'url' LIMIT 20 OFFSET ${skip})
    SELECT (SELECT count(*)::int FROM matches) AS total,
      coalesce((SELECT jsonb_agg(product ORDER BY name) FROM entries),'[]'::jsonb) AS products,
      coalesce((SELECT limited OR unavailable>0 FROM catalog),false) AS partial,
      coalesce((SELECT published_at FROM catalog),(SELECT applied_at FROM imported)) AS published_at`;
  return {page,total:Number(row.total),partial:row.partial,publishedAt:row.published_at,
    products:(row.products as PreviewProduct[]).map(productMediaIntegrity)};
}
