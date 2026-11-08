-- Product galleries contain HTTPS references, never image bytes. Reduce results
-- inside Postgres so full galleries do not travel to each chat, poll or color pass.
BEGIN;

CREATE OR REPLACE FUNCTION halodesk_catalog_compact(item jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT (item - 'gallery') || CASE WHEN jsonb_typeof(item->'gallery'->'photos')='array'
    THEN jsonb_build_object('gallerySummary',jsonb_build_object(
      'count',jsonb_array_length(item->'gallery'->'photos'),
      'limited',coalesce(item->'gallery'->'limited','false'::jsonb)))
    ELSE '{}'::jsonb END
$$;

CREATE OR REPLACE FUNCTION halodesk_catalog_draft(item jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN jsonb_typeof(item->'products')='array' THEN jsonb_set(item,'{products}',
    coalesce((SELECT jsonb_agg(halodesk_catalog_compact(p) ORDER BY n)
      FROM jsonb_array_elements(item->'products') WITH ORDINALITY AS entries(p,n)),'[]'::jsonb))
    ELSE item END
$$;

CREATE OR REPLACE FUNCTION halodesk_catalog_gallery(item jsonb, start_at int) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  WITH images AS (
    SELECT CASE WHEN jsonb_typeof(item->'gallery'->'photos')='array' THEN item->'gallery'->'photos'
      WHEN jsonb_typeof(item->'photo')='object' THEN jsonb_build_array(item->'photo') ELSE '[]'::jsonb END AS photos
  ), bounds AS (
    SELECT photos,least(24,jsonb_array_length(photos)) AS total,greatest(0,least(24,start_at)) AS skip FROM images
  ) SELECT jsonb_build_object(
    'count',total,'limited',coalesce(item->'gallery'->'limited','false'::jsonb),
    'checkedAt',coalesce(item->'gallery'->'source'->>'checkedAt',item->'photo'->'source'->>'checkedAt'),
    'next',CASE WHEN skip+4<total THEN skip+4 ELSE NULL END,
    'photos',coalesce((SELECT jsonb_agg(photo-'source' ORDER BY n) FROM (
      SELECT photo,n FROM jsonb_array_elements(photos) WITH ORDINALITY AS entries(photo,n)
      WHERE n>skip AND n<=least(total,skip+4) ORDER BY n LIMIT 4
    ) page),'[]'::jsonb)) FROM bounds
$$;

ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS color_image_bytes bigint NOT NULL DEFAULT 0;
ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS media jsonb;

-- Compute once at completion, rather than rescanning every product on each poll.
CREATE OR REPLACE FUNCTION halodesk_catalog_media(p_business uuid,p_run uuid) RETURNS jsonb
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT jsonb_build_object(
    'with_photos',count(*) FILTER(WHERE p.product ? 'photo' OR jsonb_array_length(coalesce(p.product->'gallery'->'photos','[]'::jsonb))>0),
    'without_photos',count(*) FILTER(WHERE NOT(p.product ? 'photo') AND jsonb_array_length(coalesce(p.product->'gallery'->'photos','[]'::jsonb))=0),
    'photos',coalesce(sum(CASE WHEN p.product ? 'gallery' THEN jsonb_array_length(p.product->'gallery'->'photos')
      WHEN p.product ? 'photo' THEN 1 ELSE 0 END),0),
    'capped',count(*) FILTER(WHERE p.product->'gallery'->>'limited'='true'),
    'metadata_bytes',coalesce(sum(octet_length(coalesce((p.product->'gallery')::text,''))),0)
  ) FROM business_sync_products p WHERE p.business_id=p_business AND p.run_id=p_run
$$;
COMMIT;
