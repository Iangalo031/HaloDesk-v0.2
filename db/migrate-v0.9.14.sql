BEGIN;

-- A gallery is attached to one product. Legacy detail-page galleries can be
-- verified from their source; unbound listing galleries need a fresh sync.
CREATE OR REPLACE FUNCTION halodesk_catalog_photos(item jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN jsonb_typeof(item->'gallery'->'photos')='array' AND (
      item->'gallery'->>'ownerUrl'=item->>'url' OR
      (NOT(item->'gallery' ? 'ownerUrl') AND item->'gallery'->'source'->>'url'=item->>'url'))
    THEN item->'gallery'->'photos'
    WHEN jsonb_typeof(item->'photo')='object' AND (
      item->'photo'->'source'->>'url'=item->>'url' OR (
        regexp_replace(item->'photo'->'source'->>'url','^(https?://[^/]+).*','\1')=regexp_replace(item->>'url','^(https?://[^/]+).*','\1')
        AND item->'photo'->'source'->>'url' !~* '/(?:products?|items?)/'))
    THEN jsonb_build_array(item->'photo') ELSE '[]'::jsonb END
$$;

CREATE OR REPLACE FUNCTION halodesk_catalog_compact(item jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT (item-'gallery') || CASE WHEN item ? 'gallery' THEN jsonb_build_object('gallerySummary',jsonb_build_object(
    'count',least(24,jsonb_array_length(halodesk_catalog_photos(item))),
    'limited',coalesce(item->'gallery'->'limited','false'::jsonb))) ELSE '{}'::jsonb END
$$;

-- Product identity travels with every page, and a requested variant photo is
-- first in the stable ordering. Query parameters never make us fetch a URL.
CREATE OR REPLACE FUNCTION halodesk_catalog_gallery_focus(item jsonb,start_at int,focus_url text) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  WITH images AS (
    SELECT photo,n FROM jsonb_array_elements(halodesk_catalog_photos(item)) WITH ORDINALITY entries(photo,n) WHERE n<=24
  ), ordered AS (
    SELECT photo,row_number() OVER(ORDER BY CASE WHEN photo->>'url'=focus_url OR photo->>'thumbnailUrl'=focus_url THEN 0 ELSE 1 END,n) AS position
    FROM images
  ), bounds AS (
    SELECT count(*)::int AS total,greatest(0,least(24,start_at)) AS skip FROM images
  ) SELECT jsonb_build_object(
    'schema',2,'product',jsonb_build_object('url',item->>'url','name',item->>'name'),'focusUrl',focus_url,
    'focusMatched',focus_url IS NULL OR EXISTS(SELECT 1 FROM images WHERE photo->>'url'=focus_url OR photo->>'thumbnailUrl'=focus_url),
    'count',total,'limited',coalesce(item->'gallery'->'limited','false'::jsonb),
    'checkedAt',coalesce(item->'gallery'->'source'->>'checkedAt',item->'photo'->'source'->>'checkedAt'),
    'next',CASE WHEN skip+4<total THEN skip+4 ELSE NULL END,
    'photos',coalesce((SELECT jsonb_agg(photo-'source' ORDER BY position) FROM ordered
      WHERE position>skip AND position<=least(total,skip+4)),'[]'::jsonb)
  ) FROM bounds
$$;

CREATE OR REPLACE FUNCTION halodesk_catalog_gallery(item jsonb,start_at int) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT halodesk_catalog_gallery_focus(item,start_at,NULL)
$$;
COMMIT;
