BEGIN;

CREATE TABLE IF NOT EXISTS business_sync_settings (
  business_id UUID PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  website_url TEXT NOT NULL,
  approved_url TEXT,
  frequency TEXT NOT NULL DEFAULT 'manual' CHECK (frequency IN ('manual','daily','every_other_day','weekly','monthly')),
  next_run_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS business_sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('website','csv')),
  website_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued','running','review','published','failed','discarded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  worker_token UUID,
  limited BOOLEAN NOT NULL DEFAULT false,
  discovered INT NOT NULL DEFAULT 0,
  checked INT NOT NULL DEFAULT 0,
  unavailable INT NOT NULL DEFAULT 0,
  product_count INT NOT NULL DEFAULT 0,
  catalog_live BOOLEAN NOT NULL DEFAULT false,
  error TEXT,
  knowledge JSONB NOT NULL DEFAULT '[]'::jsonb,
  facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (business_id,id),
  CHECK ((source='website')=(website_url IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS business_sync_one_pending ON business_sync_runs(business_id)
  WHERE status IN ('queued','running','review');
CREATE INDEX IF NOT EXISTS business_sync_history ON business_sync_runs(business_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS business_sync_published ON business_sync_runs(business_id,published_at DESC,id DESC)
  WHERE status='published';
CREATE UNIQUE INDEX IF NOT EXISTS business_sync_live_catalog ON business_sync_runs(business_id) WHERE catalog_live;
CREATE INDEX IF NOT EXISTS business_sync_queue ON business_sync_runs(created_at,id)
  WHERE status IN ('queued','running');
CREATE INDEX IF NOT EXISTS business_sync_due ON business_sync_settings(next_run_at) WHERE next_run_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS business_sync_pages (
  business_id UUID NOT NULL,
  run_id UUID NOT NULL,
  url TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('home','sitemap','collection','business','product')),
  priority INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','read','unavailable','ignored')),
  attempts INT NOT NULL DEFAULT 0,
  business_page JSONB,
  PRIMARY KEY(run_id,url),
  FOREIGN KEY (business_id,run_id) REFERENCES business_sync_runs(business_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS business_sync_pages_pending ON business_sync_pages(run_id,priority DESC,url) WHERE status='pending';

CREATE TABLE IF NOT EXISTS business_sync_products (
  business_id UUID NOT NULL,
  run_id UUID NOT NULL,
  product_key TEXT NOT NULL,
  name_key TEXT NOT NULL,
  confidence INT NOT NULL,
  product JSONB NOT NULL,
  search_document TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple'::regconfig,
      name_key || ' ' || coalesce(product->>'category','') || ' ' || coalesce(product->>'description','') || ' ' ||
      coalesce(product->>'sku','') || ' ' || coalesce((product->'details'->'sizes')::text,'') || ' ' ||
      coalesce((product->'details'->'colors')::text,'') || ' ' ||
      coalesce(jsonb_path_query_array(product,'$.variants[*].size')::text,'') || ' ' ||
      coalesce(jsonb_path_query_array(product,'$.variants[*].color')::text,'') || ' ' ||
      coalesce(jsonb_path_query_array(product,'$.variants[*].sku')::text,''))
  ) STORED,
  PRIMARY KEY (run_id,product_key),
  FOREIGN KEY (business_id,run_id) REFERENCES business_sync_runs(business_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS business_sync_product_names ON business_sync_products(run_id,name_key,product_key);
CREATE INDEX IF NOT EXISTS business_sync_product_search ON business_sync_products USING gin(search_document);

CREATE TABLE IF NOT EXISTS business_sync_worker (
  singleton BOOLEAN PRIMARY KEY CHECK (singleton),
  token UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE OR REPLACE FUNCTION halodesk_sync_next(p_frequency TEXT,p_zone TEXT,p_from TIMESTAMPTZ DEFAULT now())
RETURNS TIMESTAMPTZ LANGUAGE sql STABLE AS $$
  SELECT ((p_from AT TIME ZONE p_zone) + CASE p_frequency
    WHEN 'daily' THEN interval '1 day'
    WHEN 'every_other_day' THEN interval '2 days'
    WHEN 'weekly' THEN interval '1 week'
    WHEN 'monthly' THEN interval '1 month' END) AT TIME ZONE p_zone
$$;

CREATE OR REPLACE FUNCTION halodesk_sync_configure(p_business UUID,p_url TEXT,p_frequency TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM business_sync_settings WHERE business_id=p_business FOR UPDATE;
  IF EXISTS (SELECT 1 FROM business_sync_runs WHERE business_id=p_business AND status IN ('queued','running','review')) THEN
    RETURN false;
  END IF;
  INSERT INTO business_sync_settings(business_id,website_url,frequency)
    VALUES(p_business,p_url,p_frequency)
    ON CONFLICT (business_id) DO UPDATE SET
      approved_url=CASE WHEN business_sync_settings.website_url=p_url THEN business_sync_settings.approved_url END,
      website_url=p_url,frequency=p_frequency,
      next_run_at=CASE WHEN business_sync_settings.approved_url=p_url
        THEN halodesk_sync_next(p_frequency,(SELECT timezone FROM businesses WHERE id=p_business)) END;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION halodesk_sync_queue(p_business UUID,p_scheduled BOOLEAN)
RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE cfg business_sync_settings%ROWTYPE; queued UUID; due TIMESTAMPTZ; zone TEXT;
BEGIN
  SELECT * INTO cfg FROM business_sync_settings WHERE business_id=p_business FOR UPDATE;
  IF NOT FOUND OR (p_scheduled AND (cfg.approved_url IS DISTINCT FROM cfg.website_url OR cfg.next_run_at IS NULL OR cfg.next_run_at>now()))
    OR NOT EXISTS(SELECT 1 FROM businesses b JOIN business_memberships m ON m.business_id=b.id
       JOIN owner_users o ON o.id=m.owner_user_id WHERE b.id=p_business AND b.active AND m.active AND m.role='owner' AND o.active)
  THEN RETURN NULL; END IF;
  INSERT INTO business_sync_runs(business_id,source,website_url,status)
    VALUES(p_business,'website',cfg.website_url,'queued') ON CONFLICT DO NOTHING RETURNING id INTO queued;
  IF queued IS NOT NULL AND p_scheduled THEN
    SELECT timezone INTO zone FROM businesses WHERE id=p_business;
    due:=halodesk_sync_next(cfg.frequency,zone,cfg.next_run_at);
    IF due<=now() THEN due:=halodesk_sync_next(cfg.frequency,zone); END IF;
    UPDATE business_sync_settings SET next_run_at=due WHERE business_id=p_business;
  END IF;
  RETURN queued;
END $$;

CREATE OR REPLACE FUNCTION halodesk_sync_review(p_business UUID,p_run UUID,p_publish BOOLEAN,p_worker UUID DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE cfg business_sync_settings%ROWTYPE; job business_sync_runs%ROWTYPE; live_catalog UUID; live_website UUID;
BEGIN
  SELECT * INTO cfg FROM business_sync_settings WHERE business_id=p_business FOR UPDATE;
  SELECT * INTO job FROM business_sync_runs WHERE business_id=p_business AND id=p_run FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_worker IS NULL THEN
    IF job.status<>'review' THEN RETURN false; END IF;
  ELSIF job.status<>'running' OR job.worker_token IS DISTINCT FROM p_worker OR job.limited OR job.unavailable>0
        OR job.source<>'website' OR cfg.approved_url IS DISTINCT FROM job.website_url OR NOT p_publish
        OR NOT EXISTS(SELECT 1 FROM businesses b JOIN business_memberships m ON m.business_id=b.id
          JOIN owner_users o ON o.id=m.owner_user_id WHERE b.id=p_business AND b.active AND m.active AND m.role='owner' AND o.active)
        THEN
    RETURN false;
  END IF;
  IF p_publish AND job.source='website' AND cfg.website_url IS DISTINCT FROM job.website_url THEN RETURN false; END IF;

  UPDATE business_sync_runs SET status=CASE WHEN p_publish THEN 'published' ELSE 'discarded' END,
    finished_at=coalesce(finished_at,now()), published_at=CASE WHEN p_publish THEN now() END, worker_token=NULL
    WHERE business_id=p_business AND id=p_run;
  IF p_publish AND job.source='website' THEN
    UPDATE business_sync_settings SET approved_url=job.website_url,
      next_run_at=CASE
        WHEN cfg.frequency='manual' THEN NULL
        WHEN cfg.approved_url=job.website_url AND cfg.next_run_at>now() THEN cfg.next_run_at
        ELSE halodesk_sync_next(cfg.frequency,(SELECT timezone FROM businesses WHERE id=p_business)) END
      WHERE business_id=p_business;
  END IF;

  IF p_publish AND (job.product_count>0 OR NOT EXISTS (
      SELECT 1 FROM business_sync_runs WHERE business_id=p_business AND catalog_live AND source='csv')) THEN
    UPDATE business_sync_runs SET catalog_live=false WHERE business_id=p_business AND catalog_live;
    UPDATE business_sync_runs SET catalog_live=true WHERE business_id=p_business AND id=p_run;
  END IF;
  SELECT id INTO live_catalog FROM business_sync_runs WHERE business_id=p_business AND catalog_live;
  SELECT id INTO live_website FROM business_sync_runs WHERE business_id=p_business AND status='published' AND source='website'
    ORDER BY published_at DESC,id DESC LIMIT 1;
  DELETE FROM business_sync_products WHERE business_id=p_business AND run_id IS DISTINCT FROM live_catalog;
  DELETE FROM business_sync_pages WHERE business_id=p_business AND run_id=p_run;
  UPDATE business_sync_runs SET knowledge='[]'::jsonb,facts='[]'::jsonb
    WHERE business_id=p_business AND id IS DISTINCT FROM live_website
      AND (knowledge<>'[]'::jsonb OR facts<>'[]'::jsonb);
  DELETE FROM business_sync_runs WHERE business_id=p_business AND id IS DISTINCT FROM live_catalog AND id IS DISTINCT FROM live_website
    AND id IN (SELECT id FROM business_sync_runs WHERE business_id=p_business ORDER BY created_at DESC,id DESC OFFSET 8);
  RETURN true;
END $$;

COMMIT;
