import {randomUUID} from 'node:crypto';
import {db} from './db';
import {createSyncCrawler, syncStartPages, type PendingSyncPage, type SyncPageResult} from './business-sync-crawl';
import {syncCatalogLimit, syncPageLimit} from './business-sync-model';
import {businessSyncEnabled, queueWebsiteSync, reviewSync, syncProductRows} from './business-sync';
import {buildWebsiteKnowledge,syncedGalleryPageLimit,websiteKnowledgePageLimit} from './website-knowledge';
import {readWebsiteBusinessFacts, type WebsiteBusinessPage} from './website-business';
import {syncCatalogColors} from './catalog-color-sync';
import {prepareSyncBookingDrafts} from './sync-booking-drafts';

const fetchBatchSize = 5;
const workerTimeMs = 165_000;
type Job = {id: string; business_id: string; website_url: string};

async function queueDueSyncs() {
  const due = await db()`SELECT s.business_id FROM business_sync_settings s JOIN businesses b ON b.id=s.business_id
    WHERE s.next_run_at<=now() AND s.approved_url=s.website_url AND b.active
      AND EXISTS(SELECT 1 FROM business_memberships m JOIN owner_users o ON o.id=m.owner_user_id
        WHERE m.business_id=b.id AND m.active AND m.role='owner' AND o.active)
      AND NOT EXISTS(SELECT 1 FROM business_sync_runs j WHERE j.business_id=s.business_id AND j.status IN ('queued','running','review'))
    ORDER BY s.next_run_at,s.business_id LIMIT 8`;
  for (const {business_id} of due) await queueWebsiteSync(business_id,true);
}

async function claimJob(token: string, businessId?: string): Promise<Job | undefined> {
  const [job] = await db()`WITH next AS (
    SELECT j.id FROM business_sync_runs j JOIN businesses b ON b.id=j.business_id
    WHERE j.status IN ('queued','running') AND j.source='website' AND b.active
      AND (${businessId??null}::uuid IS NULL OR j.business_id=${businessId??null}::uuid)
      AND EXISTS(SELECT 1 FROM business_memberships m JOIN owner_users o ON o.id=m.owner_user_id
        WHERE m.business_id=b.id AND m.active AND m.role='owner' AND o.active)
    ORDER BY (j.status='running') DESC,j.created_at,j.id LIMIT 1
    FOR UPDATE OF j SKIP LOCKED
  )
  UPDATE business_sync_runs j SET status='running',worker_token=${token} FROM next WHERE j.id=next.id
  RETURNING j.id,j.business_id,j.website_url`;
  return job as Job | undefined;
}

async function saveBatch(job: Job, token: string, batch: SyncPageResult[]) {
  const sql=db(), {id,business_id:business}=job;
  const pages=JSON.stringify(batch.map(({url,status,business_page})=>({url,status,business_page:business_page??null})));
  const links=JSON.stringify([...new Map(batch.flatMap(page=>page.links.map(link=>[link.url,link] as const))).values()]);
  const products=JSON.stringify(syncProductRows(batch.flatMap(page=>page.products)));
  const pageError=batch.find(page=>page.status==='unavailable'&&page.error)?.error??null;
  await sql.transaction([
    sql`UPDATE business_sync_pages p SET status=item.status,attempts=p.attempts+1,business_page=item.business_page
      FROM jsonb_to_recordset(${pages}::jsonb) AS item(url text,status text,business_page jsonb),business_sync_runs j
      WHERE p.run_id=${id} AND p.business_id=${business} AND p.url=item.url AND p.status='pending'
        AND j.id=p.run_id AND j.status='running' AND j.worker_token=${token}`,
    sql`INSERT INTO business_sync_pages(business_id,run_id,url,kind,priority)
      SELECT j.business_id,j.id,candidate.url,candidate.kind,candidate.priority
      FROM business_sync_runs j CROSS JOIN (
        WITH incoming AS (
          SELECT item.*,row_number() OVER(PARTITION BY item.kind ORDER BY item.priority DESC,item.url) AS position
          FROM jsonb_to_recordset(${links}::jsonb) AS item(url text,kind text,priority int)
          WHERE NOT EXISTS(SELECT 1 FROM business_sync_pages p WHERE p.run_id=${id} AND p.url=item.url)
        ), known AS (
          SELECT kind,count(*) AS amount FROM business_sync_pages WHERE run_id=${id} GROUP BY kind
        )
        SELECT item.* FROM incoming item LEFT JOIN known USING(kind)
        WHERE item.position<=CASE item.kind WHEN 'sitemap' THEN 32 WHEN 'business' THEN 40
          WHEN 'collection' THEN 200 ELSE ${syncPageLimit} END - coalesce(known.amount,0)
        ORDER BY item.priority DESC,item.url
        LIMIT (SELECT greatest(0,${syncPageLimit}-count(*)) FROM business_sync_pages WHERE run_id=${id})
      ) candidate WHERE j.id=${id} AND j.business_id=${business} AND j.status='running' AND j.worker_token=${token}
      ON CONFLICT DO NOTHING`,
    sql`WITH candidates AS (
        SELECT item.*,p.product_key IS NOT NULL AS existing
        FROM jsonb_to_recordset(${products}::jsonb) AS item(product_key text,name_key text,confidence int,product jsonb)
        LEFT JOIN business_sync_products p ON p.run_id=${id} AND p.product_key=item.product_key
      ), ranked AS (
        SELECT *,row_number() OVER(PARTITION BY existing ORDER BY confidence DESC,product_key) AS position FROM candidates
      ), room AS (
        SELECT greatest(0,${syncCatalogLimit}-count(*)) AS slots FROM business_sync_products WHERE run_id=${id}
      )
      INSERT INTO business_sync_products AS saved(business_id,run_id,product_key,name_key,confidence,product)
      SELECT j.business_id,j.id,r.product_key,r.name_key,r.confidence,r.product
      FROM ranked r CROSS JOIN room CROSS JOIN business_sync_runs j
      WHERE (r.existing OR r.position<=room.slots) AND j.id=${id} AND j.business_id=${business} AND j.status='running' AND j.worker_token=${token}
      ON CONFLICT (run_id,product_key) DO UPDATE SET
        name_key=CASE WHEN excluded.confidence>saved.confidence THEN excluded.name_key ELSE saved.name_key END,
        confidence=greatest(saved.confidence,excluded.confidence),
        product=CASE WHEN excluded.name_key=saved.name_key THEN
          CASE WHEN excluded.confidence>=saved.confidence THEN saved.product || excluded.product ELSE excluded.product || saved.product END
          ELSE excluded.product END
      WHERE excluded.name_key=saved.name_key OR excluded.confidence>saved.confidence`,
    sql`UPDATE business_sync_runs j SET
        discovered=(SELECT count(*) FROM business_sync_pages p WHERE p.run_id=j.id),
        checked=(SELECT count(*) FROM business_sync_pages p WHERE p.run_id=j.id AND p.status<>'pending'),
        unavailable=(SELECT count(*) FROM business_sync_pages p WHERE p.run_id=j.id AND p.status='unavailable'),
        product_count=(SELECT count(*) FROM business_sync_products p WHERE p.run_id=j.id),
        limited=j.limited OR ${batch.some(page=>page.limited)}
          OR EXISTS(SELECT 1 FROM jsonb_to_recordset(${links}::jsonb) AS item(url text) WHERE NOT EXISTS(
              SELECT 1 FROM business_sync_pages p WHERE p.run_id=j.id AND p.url=item.url))
          OR EXISTS(SELECT 1 FROM jsonb_to_recordset(${products}::jsonb) AS item(product_key text) WHERE NOT EXISTS(
              SELECT 1 FROM business_sync_products p WHERE p.run_id=j.id AND p.product_key=item.product_key)),
        error=coalesce(j.error,${pageError}::text)
      WHERE j.id=${id} AND j.business_id=${business} AND j.status='running' AND j.worker_token=${token}`,
  ]);
}

async function finishJob(job: Job, token: string, deadline:number) {
  const sql=db(),{id,business_id:business}=job;
  const pages=await sql`WITH readable AS (
    SELECT kind,priority,url,business_page FROM business_sync_pages WHERE business_id=${business} AND run_id=${id}
      AND status='read' AND business_page IS NOT NULL
  ), business_pages AS (
    SELECT * FROM readable ORDER BY (kind='home') DESC,priority DESC,url LIMIT ${websiteKnowledgePageLimit}
  ), galleries AS (
    SELECT page.kind,page.priority,page.url,
      jsonb_build_object('url',business_page->>'url','title',business_page->>'title','text','',
        'galleryPhotos',business_page->'galleryPhotos') AS business_page
    FROM readable page WHERE jsonb_typeof(business_page->'galleryPhotos')='array'
      AND NOT EXISTS(SELECT 1 FROM business_pages original WHERE original.url=page.url)
    ORDER BY (kind='home') DESC,priority DESC,page.url LIMIT ${syncedGalleryPageLimit}
  ), selected AS (
    SELECT * FROM business_pages UNION ALL SELECT * FROM galleries
  ) SELECT kind,business_page FROM selected ORDER BY (kind='home') DESC,priority DESC,url`;
  const home=pages.find(page=>page.kind==='home')?.business_page as WebsiteBusinessPage | undefined;
  const businessPages=pages.map(page=>page.business_page as WebsiteBusinessPage);
  const knowledge=home?buildWebsiteKnowledge(businessPages,home.url,{includeExtraGalleries:true}):[];
  const facts=home?readWebsiteBusinessFacts(businessPages.slice(0,websiteKnowledgePageLimit),[]):[];
  if(knowledge.length&&deadline-performance.now()<4_000)return;
  const booking=await prepareSyncBookingDrafts(job,token,knowledge,deadline);
  const [finished]=await sql`UPDATE business_sync_runs SET knowledge=${JSON.stringify(knowledge)}::jsonb,
      facts=${JSON.stringify(facts)}::jsonb,booking_drafts=${booking?JSON.stringify(booking):null}::jsonb,
      finished_at=now(),media=halodesk_catalog_media(business_id,id)
    WHERE business_id=${business} AND id=${id} AND status='running' AND worker_token=${token}
    RETURNING product_count`;
  if (!finished) return;
  if (!home || (!knowledge.length && !facts.length && !finished.product_count)) {
    await sql.transaction([
      sql`UPDATE business_sync_runs SET status='failed',worker_token=NULL,
          error=coalesce(error,'No readable public business information was found. Check the homepage or use a catalog CSV.')
        WHERE business_id=${business} AND id=${id} AND status='running' AND worker_token=${token}`,
      sql`DELETE FROM business_sync_pages WHERE business_id=${business} AND run_id=${id}
        AND EXISTS(SELECT 1 FROM business_sync_runs WHERE id=${id} AND status='failed')`,
      sql`DELETE FROM business_sync_products WHERE business_id=${business} AND run_id=${id}
        AND EXISTS(SELECT 1 FROM business_sync_runs WHERE id=${id} AND status='failed')`,
      sql`DELETE FROM business_sync_runs WHERE business_id=${business} AND status='failed' AND id IN (
        SELECT id FROM business_sync_runs WHERE business_id=${business} AND status='failed' ORDER BY created_at DESC,id DESC OFFSET 8)`,
    ]);
    return;
  }
  if (await reviewSync(business,id,true,token)) return;
  await sql.transaction([
    sql`UPDATE business_sync_runs SET status='review',worker_token=NULL
      WHERE business_id=${business} AND id=${id} AND status='running' AND worker_token=${token}`,
    sql`DELETE FROM business_sync_pages WHERE business_id=${business} AND run_id=${id}
      AND EXISTS(SELECT 1 FROM business_sync_runs WHERE id=${id} AND status='review')`,
  ]);
}

export async function runBusinessSync({budgetMs=workerTimeMs,businessId}:{budgetMs?:number;businessId?:string}={}) {
  if (!businessSyncEnabled()) return {worked:false,more:false};
  const sql=db(),token=randomUUID();
  const [lease]=await sql`INSERT INTO business_sync_worker(singleton,token,expires_at) VALUES(true,${token},now()+interval '4 minutes')
    ON CONFLICT (singleton) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at
      WHERE business_sync_worker.expires_at<now() RETURNING token`;
  if (!lease) return {worked:false,more:false};
  const budget=Math.min(budgetMs,workerTimeMs);
  const deadline=performance.now()+budget;
  const signal=AbortSignal.timeout(budget);
  try {
    if (!businessId) await queueDueSyncs();
    const job=await claimJob(token,businessId);
    if (!job) return {worked:false,more:false};
    const [home]=syncStartPages(job.website_url);
    await sql`INSERT INTO business_sync_pages(business_id,run_id,url,kind,priority)
      VALUES(${job.business_id},${job.id},${home.url},${home.kind},${home.priority}) ON CONFLICT DO NOTHING`;
    const crawler=createSyncCrawler(job.website_url,signal);
    while (!signal.aborted) {
      const batch=await sql`SELECT url,kind,priority,attempts FROM business_sync_pages
        WHERE business_id=${job.business_id} AND run_id=${job.id} AND status='pending'
        ORDER BY priority DESC,url LIMIT ${fetchBatchSize}` as PendingSyncPage[];
      if (!batch.length) {
        if (!await syncCatalogColors(job,token,signal)) continue;
        await finishJob(job,token,deadline);
        break;
      }
      const results=await Promise.all(batch.map(page=>crawler.read(page)));
      if (signal.aborted) break;
      await saveBatch(job,token,results);
    }
    const [pending]=await sql`SELECT EXISTS(SELECT 1 FROM business_sync_runs j JOIN businesses b ON b.id=j.business_id
      WHERE j.status IN ('queued','running') AND b.active
        AND (${businessId??null}::uuid IS NULL OR j.business_id=${businessId??null}::uuid)
        AND EXISTS(SELECT 1 FROM business_memberships m JOIN owner_users o ON o.id=m.owner_user_id
          WHERE m.business_id=b.id AND m.active AND m.role='owner' AND o.active)) AS more`;
    return {worked:true,more:pending.more===true};
  } finally {
    await sql`DELETE FROM business_sync_worker WHERE singleton AND token=${token}`;
  }
}
