BEGIN;

ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS color_requests INT NOT NULL DEFAULT 0 CHECK (color_requests>=0);
ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS color_fetches INT NOT NULL DEFAULT 0 CHECK (color_fetches>=0);
ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS color_cache_hits INT NOT NULL DEFAULT 0 CHECK (color_cache_hits>=0);
ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS colors_checked INT NOT NULL DEFAULT 0 CHECK (colors_checked>=0);

ALTER TABLE business_sync_products ADD COLUMN IF NOT EXISTS color_search TSVECTOR GENERATED ALWAYS AS (
  to_tsvector('simple'::regconfig,coalesce(product->'catalogColors'->>'search',''))
) STORED;
CREATE INDEX IF NOT EXISTS business_sync_color_search ON business_sync_products USING gin(color_search);

-- Derived color estimates only. No image binaries or cross-business shared mappings.
CREATE TABLE IF NOT EXISTS business_catalog_color_cache (
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  input_hash TEXT NOT NULL CHECK (input_hash ~ '^[a-f0-9]{64}$'),
  product_key TEXT NOT NULL,
  image_hash TEXT NOT NULL CHECK (image_hash ~ '^[a-f0-9]{64}$'),
  result JSONB NOT NULL CHECK (jsonb_typeof(result)='object'),
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(business_id,input_hash)
);
CREATE INDEX IF NOT EXISTS business_catalog_color_product ON business_catalog_color_cache(business_id,product_key,last_used_at);
CREATE INDEX IF NOT EXISTS business_catalog_color_expiry ON business_catalog_color_cache(last_used_at);

CREATE TABLE IF NOT EXISTS business_catalog_color_usage (
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  requests INT NOT NULL CHECK (requests BETWEEN 0 AND 40),
  PRIMARY KEY(business_id,day)
);

-- Reserve before starting work. Daily usage survives pruning/discarding old sync runs.
CREATE OR REPLACE FUNCTION halodesk_color_reserve(p_business UUID,p_run UUID,p_worker UUID,p_kind TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE job business_sync_runs%ROWTYPE; spent INT;
BEGIN
  SELECT * INTO job FROM business_sync_runs WHERE id=p_run AND business_id=p_business FOR UPDATE;
  IF NOT FOUND OR job.status<>'running' OR job.worker_token IS DISTINCT FROM p_worker THEN RETURN false; END IF;
  IF NOT EXISTS(SELECT 1 FROM businesses b JOIN business_memberships m ON m.business_id=b.id
      JOIN owner_users o ON o.id=m.owner_user_id WHERE b.id=p_business AND b.active AND m.active AND m.role='owner' AND o.active) THEN RETURN false; END IF;
  IF p_kind='image' THEN
    IF job.color_fetches>=32 THEN RETURN false; END IF;
    UPDATE business_sync_runs SET color_fetches=color_fetches+1 WHERE id=p_run AND business_id=p_business;
    RETURN true;
  ELSIF p_kind='vision' THEN
    IF job.color_requests>=12 THEN RETURN false; END IF;
    INSERT INTO business_catalog_color_usage(business_id,day,requests)
      VALUES(p_business,(now() AT TIME ZONE 'UTC')::date,1)
      ON CONFLICT(business_id,day) DO UPDATE SET requests=business_catalog_color_usage.requests+1
        WHERE business_catalog_color_usage.requests<40 RETURNING requests INTO spent;
    IF spent IS NULL THEN RETURN false; END IF;
    UPDATE business_sync_runs SET color_requests=color_requests+1 WHERE id=p_run AND business_id=p_business;
    RETURN true;
  END IF;
  RETURN false;
END $$;

COMMIT;
