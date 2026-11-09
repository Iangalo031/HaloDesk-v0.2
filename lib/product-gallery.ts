import {normalizeProductPhoto, type GalleryPhoto, type ProductPhotoAsset} from './product-media';

export const productGalleryLimit = 24;
export const productGalleryPageSize = 4;
export type ProductGalleryPhoto = GalleryPhoto & {colors?: string[]; skus?: string[]};
export type ProductGallery = {
  ownerUrl?: string;
  photos: ProductGalleryPhoto[];
  source: {url: string; checkedAt: string};
  limited: boolean;
};
export type ProductGallerySummary = {count: number; limited: boolean};
export type ProductGalleryPage = ProductGallerySummary & {
  photos: ProductGalleryPhoto[]; next: number | null; checkedAt?: string;
  schema?: 2; product?: {name:string;url:string}; focusMatched?: boolean; focusUrl?:string|null;
};

const labels = (value: unknown, max: number): string[] => Array.isArray(value)
  ? [...new Set(value.filter((v): v is string => typeof v === 'string')
    .map(v => v.replace(/[\p{Cc}<>]/gu, ' ').trim().slice(0, max)).filter(Boolean))].slice(0, 24) : [];

/** Metadata only. Never fetch images, guess CDN transforms, or remove variant/version query parameters. */
export function productGallery(value: unknown, source: ProductGallery['source'], limited = false, ownerUrl?: string): ProductGallery | undefined {
  if (!Array.isArray(value)) return;
  const photos: ProductGalleryPhoto[] = [];
  let capped = limited || value.length > 256;
  for (const raw of value.slice(0, 256)) {
    const asset = normalizeProductPhoto(raw);
    if (!asset) continue;
    const previous = photos.find(photo => photo.url === asset.url || photo.thumbnailUrl === asset.url || asset.thumbnailUrl === photo.url);
    const colors = labels([...(previous?.colors ?? []), ...labels(raw.colors, 50)], 50);
    const skus = labels([...(previous?.skus ?? []), ...labels(raw.skus, 64)], 64);
    if (previous) {
      // A declared thumbnail pair is evidence of identity; similar filenames are not.
      if (asset.thumbnailUrl === previous.url) Object.assign(previous, asset);
      else if (!previous.thumbnailUrl && asset.thumbnailUrl) previous.thumbnailUrl = asset.thumbnailUrl;
      if (colors.length) previous.colors = colors;
      if (skus.length) previous.skus = skus;
      continue;
    }
    if (photos.length >= productGalleryLimit) {capped = true; continue;}
    const alt = typeof raw.alt === 'string' ? raw.alt.replace(/[\p{Cc}<>]/gu, ' ').trim().slice(0, 160) : '';
    photos.push({...asset, ...(alt ? {alt} : {}), ...(colors.length ? {colors} : {}), ...(skus.length ? {skus} : {})});
  }
  return photos.length ? {photos, source, limited: capped, ...(ownerUrl?{ownerUrl}:{})} : undefined;
}

export function gallerySummary(product: {gallery?: ProductGallery; gallerySummary?: ProductGallerySummary; photo?: ProductPhotoAsset}): ProductGallerySummary {
  return product.gallerySummary ?? {count: product.gallery?.photos.length ?? (product.photo ? 1 : 0), limited: product.gallery?.limited ?? false};
}

/** Only application-owned metadata endpoints may be restored from saved chat attachments. */
export function galleryEndpoint(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2_500 || !/^\/api\/(?:preview\/photos|public\/business\/[a-z0-9][a-z0-9-]{0,99}\/photos)\?product=/i.test(value)) return;
  try {
    const url = new URL(value, 'https://halodesk.invalid');
    if (url.hash || [...url.searchParams.keys()].some(key => !['product','schema'].includes(key)) || url.searchParams.getAll('product').length !== 1 ||
        (url.searchParams.has('schema') && (url.searchParams.getAll('schema').length!==1 || url.searchParams.get('schema')!=='2'))) return;
    const product = url.searchParams.get('product');
    if (!product || product.length > 1_024 || !/^https?:\/\//i.test(product)) return;
    url.searchParams.set('schema','2');
    return url.pathname + url.search;
  } catch {return;}
}
