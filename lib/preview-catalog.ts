import type {ImportDraft} from './import-draft';
import type {ReceptionistProfile} from './receptionist-style';
import {normalizeProductPhoto, type ProductPhotoAsset} from './product-media';
import {validatePublicWebsiteUrl} from './website-safety';
import type {CatalogColors, ColorPhoto} from './catalog-colors';
import type {ProductGallery, ProductGallerySummary} from './product-gallery';

export type WebsiteLink = {label: string; url: string};
export type WebsiteObservation = {url: string; checkedAt: string};
export type PreviewVariant = {
  sku?: string;
  size: string | null;
  color: string | null;
  price: {amount: number; currency: string} | null;
  stock: 'in_stock' | 'out_of_stock' | 'preorder' | 'backorder' | null;
  url: string | null;
  source: WebsiteObservation;
  photo?: ProductPhotoAsset;
};
export type PreviewProduct = {
  sku?: string;
  name: string;
  category: string;
  description: string;
  url: string | null;
  variants?: PreviewVariant[];
  photo?: ProductPhotoAsset & {source: WebsiteObservation};
  colorPhotos?: ColorPhoto[];
  gallery?: ProductGallery;
  gallerySummary?: ProductGallerySummary;
  catalogColors?: CatalogColors;
  bestseller?: WebsiteObservation;
  details?: {
    source: WebsiteObservation;
    sizes: string[];
    colors: string[];
    sizeChart?: {measurements: string | null};
  };
};
export type WebsiteProductObservation = PreviewProduct & {listing?: WebsiteObservation};
export type PreviewDraft = ImportDraft & {receptionistProfile?: ReceptionistProfile};

export const catalogKey = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function websiteSource(value: unknown) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
  try {
    return validatePublicWebsiteUrl(value);
  } catch {
    return null;
  }
}

export function catalogUrl(value: unknown, page: URL) {
  if (typeof value !== 'string' || !value.trim() || value.length > 1024) return null;
  try {
    const url = websiteSource(new URL(value, page).href);
    if (!url || url.origin !== page.origin || /\/(?:cart|checkout|account|login|admin|api)(?:\/|$)/i.test(url.pathname)) return null;
    const query = new URLSearchParams();
    for (const key of ['product', 'product_id', 'slug', 'variant', 'size', 'color']) {
      const option = url.searchParams.get(key);
      if (option && /^[\p{L}\p{N} _-]{1,100}$/u.test(option)) query.set(key, option);
    }
    url.search = query.toString();
    return url;
  } catch {
    return null;
  }
}

export function isProductUrl(url: URL) {
  return /\/(?:products?|items?)\/[^/]+/i.test(url.pathname) || ['product', 'product_id'].some(key => url.searchParams.has(key));
}

export function productUrlKey(value: string | null, site: URL) {
  const url = catalogUrl(value, site);
  if (!url) return '';
  for (const key of ['variant', 'size', 'color']) url.searchParams.delete(key);
  return url.pathname.replace(/\/$/, '') + url.search;
}

export function normalizePreviewProducts(value: unknown): PreviewProduct[] {
  if (!Array.isArray(value)) return [];
  const names = new Set<string>();
  const products: PreviewProduct[] = [];
  for (const item of value.slice(0, 30)) {
    if (!item || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 90);
    const key = catalogKey(name);
    if (!key || names.has(key)) continue;
    names.add(key);
    products.push({
      name,
      category: typeof item.category === 'string' ? item.category.trim().slice(0, 70) : '',
      description: typeof item.description === 'string' ? item.description.trim().slice(0, 240) : '',
      url: null,
    });
  }
  return products;
}

export function matchWebsiteProducts(products: PreviewProduct[], links: WebsiteLink[], source: string, excerpt: string, observations: WebsiteProductObservation[] = [], limit = 24) {
  const site = websiteSource(source);
  if (!site) return [];
  const visibleNames = ' ' + catalogKey(excerpt) + ' ';
  const candidates = links.flatMap(link => {
    const url = catalogUrl(link.url, site);
    if (!url || !isProductUrl(url)) return [];
    const slug = url.pathname.split('/').filter(Boolean).at(-1) || '';
    return [{label: catalogKey(link.label), slug: catalogKey(slug), url: url.href}];
  });
  const result = new Map<string, PreviewProduct>();
  for (const product of [...products, ...observations]) {
    if (result.size >= limit) break;
    const name = catalogKey(product.name);
    if (!name || result.has(name)) continue;
    const labeled = candidates.filter(link => link.label === name);
    const linkedDestinations = new Set(labeled.map(link => productUrlKey(link.url, site)));
    const match = linkedDestinations.size === 1 ? labeled[0] : undefined;
    const sameName = observations.filter(item => catalogKey(item.name) === name);
    const destination = productUrlKey(match?.url ?? null, site);
    const observedUrls = new Set(sameName.map(item => productUrlKey(item.url, site)).filter(Boolean));
    const observed = observedUrls.size === 1 ? sameName : sameName.filter(item => destination && productUrlKey(item.url, site) === destination);
    const detailPage = observed.find(item => item.details);
    const offer = observed.find(item => item.variants?.length);
    const observedUrl = detailPage?.url ?? offer?.url ??
      observed.find(item => item.url && !item.bestseller && !item.listing)?.url ??
      observed.find(item => item.listing)?.url;
    const linkedUrl = observedUrl ?? match?.url ?? null;
    const linkedKey = productUrlKey(linkedUrl, site);
    const atDestination = observations.filter(item => linkedKey && productUrlKey(item.url, site) === linkedKey);
    const verifiedProducts = atDestination.filter(item => !item.listing && !item.bestseller);
    const detailIdentities = verifiedProducts.filter(item => item.details);
    const identities = detailIdentities.length ? detailIdentities
      : verifiedProducts.length ? verifiedProducts : atDestination.filter(item => item.listing);
    const conflictingName = identities.some(item => catalogKey(item.name) !== name);
    if (!sameName.length && !labeled.length && !visibleNames.includes(' ' + name + ' ')) continue;
    // A bare alias needs a matching slug. A paired catalog card can establish
    // a name and URL, subject to stronger evidence from the destination.
    const url = conflictingName || (observedUrls.size > 1 && !observed.length)
      ? null : observedUrl ?? (match?.slug === name ? match.url : null);
    const badge = observed.find(item => item.bestseller && productUrlKey(item.url, site) === productUrlKey(url, site));
    const photoRecord = [detailPage, ...observed].find(item =>
      item?.photo && url && productUrlKey(item.url, site) === productUrlKey(url, site));
    const photo = normalizeProductPhoto(photoRecord?.photo);
    const galleryRecord = [detailPage, ...observed].find(item => item?.gallery && url &&
      productUrlKey(item.url, site) === productUrlKey(url, site));
    const sku = detailPage?.sku ?? offer?.sku ?? observed.find(item=>item.sku)?.sku;
    result.set(name, {
      name: detailPage?.name ?? product.name,
      description: detailPage?.description || product.description || offer?.description || observed.find(item=>item.description)?.description || '',
      category: product.category || offer?.category || '',
      url,
      ...(url && sku ? {sku} : {}),
      ...(url && offer?.variants?.length ? {variants: offer.variants} : {}),
      ...(url && detailPage?.details ? {details: detailPage.details} : {}),
      ...(url && detailPage?.colorPhotos?.length ? {colorPhotos: detailPage.colorPhotos} : {}),
      ...(photo && photoRecord?.photo ? {photo: {...photo, source: photoRecord.photo.source}} : {}),
      ...(galleryRecord?.gallery ? {gallery: galleryRecord.gallery} : {}),
      ...(badge ? {bestseller: badge.bestseller} : {}),
    });
  }
  return [...result.values()];
}
