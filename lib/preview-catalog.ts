import type {ImportDraft} from './import-draft';
import {validatePublicWebsiteUrl} from './website-safety';
import type {WebsiteBusinessFact} from './website-business';

export type WebsiteLink = {label: string; url: string};
export type WebsiteObservation = {url: string; checkedAt: string};
export type PreviewVariant = {
  size: string | null;
  color: string | null;
  price: {amount: number; currency: string} | null;
  stock: 'in_stock' | 'out_of_stock' | 'preorder' | 'backorder' | null;
  url: string | null;
  source: WebsiteObservation;
};
export type PreviewProduct = {
  name: string;
  category: string;
  description: string;
  url: string | null;
  variants?: PreviewVariant[];
  bestseller?: WebsiteObservation;
};
export type PreviewDraft = ImportDraft & {products?: PreviewProduct[]; websiteFacts?: WebsiteBusinessFact[]};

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

function productUrlKey(value: string | null, site: URL) {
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

export function matchWebsiteProducts(products: PreviewProduct[], links: WebsiteLink[], source: string, excerpt: string, observations: PreviewProduct[] = []) {
  const site = websiteSource(source);
  if (!site) return [];
  const visibleNames = ' ' + catalogKey(excerpt) + ' ';
  const candidates = links.flatMap(link => {
    const url = catalogUrl(link.url, site);
    if (!url || (url.pathname === '/' && !url.search)) return [];
    const slug = url.pathname.split('/').filter(Boolean).at(-1) || '';
    return [{label: catalogKey(link.label), slug: catalogKey(slug), url: url.href}];
  });
  const result = new Map<string, PreviewProduct>();
  for (const product of [...products, ...observations]) {
    if (result.size >= 24) break;
    const name = catalogKey(product.name);
    if (!name || result.has(name)) continue;
    const match = candidates.find(link => link.label === name || link.slug === name);
    const sameName = observations.filter(item => catalogKey(item.name) === name);
    const destination = productUrlKey(match?.url ?? null, site);
    const observedUrls = new Set(sameName.map(item => productUrlKey(item.url, site)).filter(Boolean));
    const observed = observedUrls.size === 1 ? sameName : sameName.filter(item => destination && productUrlKey(item.url, site) === destination);
    const details = observed.find(item => item.variants?.length);
    const badge = observed.find(item => item.bestseller);
    const observedUrl = observed.find(item => item.url)?.url;
    const conflictingName = observations.some(item => Array.isArray(item.variants) && destination && productUrlKey(item.url, site) === destination && catalogKey(item.name) !== name);
    if (!observed.length && !match && !visibleNames.includes(' ' + name + ' ')) continue;
    result.set(name, {
      name: product.name,
      description: product.description || details?.description || '',
      category: product.category || details?.category || '',
      url: details?.url ?? (conflictingName ? null : observedUrl ?? match?.url ?? null),
      ...(details ? {variants: details.variants} : {}),
      ...(badge && !conflictingName ? {bestseller: badge.bestseller} : {}),
    });
  }
  return [...result.values()];
}
