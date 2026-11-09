import {db} from './db';
import {gallerySummary, productGallery, productGalleryPageSize, type ProductGalleryPage} from './product-gallery';
import {normalizeProductCards, productPhotoUrl, type ProductCard} from './product-media';
import {RequestError} from './request-security';
import type {PreviewProduct} from './preview-catalog';

export function galleryRequest(request: Request) {
  const query = new URL(request.url).searchParams;
  const product = query.get('product') ?? '', rawOffset = query.get('offset') ?? '0';
  const focus=query.get('focus');
  if (!product || product.length > 1_024 || !/^https?:\/\//i.test(product) ||
      !/^(?:0|[1-9]\d?)$/.test(rawOffset) || Number(rawOffset) > 20 || Number(rawOffset) % productGalleryPageSize ||
      (focus!==null&&!productPhotoUrl(focus))) {
    throw new RequestError('Choose a captured product photo page.',400);
  }
  return {product, offset:Number(rawOffset),focus:focus?productPhotoUrl(focus):null};
}

/** The selection has already been grounded; the model never authors gallery endpoints. */
export function attachCatalogGalleries<T extends {reply:string;product_cards?: ProductCard[]}>(answer: T, products: PreviewProduct[],
  base: '/api/preview/photos' | `/api/public/business/${string}/photos`): T {
  if (!answer.product_cards?.length) return answer;
  return {...answer, product_cards:normalizeProductCards(answer.product_cards.map(card => {
    const product = products.find(item => item.url === card.url && item.name === card.name);
    const summary = product ? gallerySummary(product) : null;
    return summary && summary.count > 1 ? {...card, photoGallery:{...summary,href:base+'?product='+encodeURIComponent(card.url)}} : card;
  }))};
}

export function safeGalleryPage(raw: unknown,expectedProduct:string,focus:string|null=null): ProductGalleryPage {
  const value = raw as ProductGalleryPage | null;
  if (!value || value.schema!==2 || value.product?.url!==expectedProduct || (focus!==null&&value.focusUrl!==focus) || !Number.isInteger(value.count) || value.count < 0 || value.count > 24) throw new RequestError('These photos do not match the requested product. Open its product page instead.',409);
  const normalized = productGallery(value.photos, {url:'',checkedAt:''});
  return {schema:2,product:{url:expectedProduct,name:typeof value.product.name==='string'?value.product.name.slice(0,90):''},
    focusUrl:focus,focusMatched:value.focusMatched===true,count:value.count, limited:value.limited === true, photos:normalized?.photos.slice(0,4) ?? [],
    next:Number.isInteger(value.next) && value.next! > 0 && value.next! <= 20 && value.next! % 4 === 0 ? value.next : null,
    ...(typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt)) ? {checkedAt:value.checkedAt} : {})};
}

export async function publishedGallery(slug: string, product: string, offset: number,focus:string|null=null) {
  const [row] = await db()`SELECT halodesk_catalog_gallery_focus(p.product,${offset},${focus}) AS gallery
    FROM businesses b JOIN business_sync_runs j ON j.business_id=b.id AND j.catalog_live AND j.status='published'
    JOIN business_sync_products p ON p.business_id=b.id AND p.run_id=j.id
    WHERE b.slug=${slug} AND b.active=true AND p.product->>'url'=${product} LIMIT 1`;
  if (row) return safeGalleryPage(row.gallery,product,focus);
  // A business may have reviewed a quick import before enabling full catalog sync.
  // Once a catalog is live, never resurrect removed images from an old import.
  const [imported] = await db()`SELECT halodesk_catalog_gallery_focus(p,${offset},${focus}) AS gallery FROM (
      SELECT i.draft FROM import_jobs i JOIN businesses b ON b.id=i.business_id
      WHERE b.slug=${slug} AND b.active=true AND i.status='applied'
        AND (jsonb_typeof(i.draft->'websiteKnowledge')='array' OR jsonb_typeof(i.draft->'products')='array' OR jsonb_typeof(i.draft->'websiteFacts')='array')
        AND NOT EXISTS(SELECT 1 FROM business_sync_runs j WHERE j.business_id=b.id AND j.catalog_live)
      ORDER BY i.applied_at DESC NULLS LAST,i.created_at DESC,i.id DESC LIMIT 1
    ) latest CROSS JOIN LATERAL jsonb_array_elements(coalesce(latest.draft->'products','[]'::jsonb)) p
    WHERE p->>'url'=${product} LIMIT 1`;
  if (!imported) throw new RequestError('This product has no published photos.',404);
  return safeGalleryPage(imported.gallery,product,focus);
}
