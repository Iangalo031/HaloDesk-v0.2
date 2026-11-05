import type {ImportDraft} from './import-draft';
import {validatePublicWebsiteUrl} from './website-safety';

export type WebsiteLink = {label: string; url: string};
export type PreviewProduct = {name: string; category: string; description: string; url: string | null};
export type PreviewDraft = ImportDraft & {products?: PreviewProduct[]};

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function websiteSource(value: unknown) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
  try {
    return validatePublicWebsiteUrl(value);
  } catch {
    return null;
  }
}

export function normalizePreviewProducts(value: unknown): PreviewProduct[] {
  if (!Array.isArray(value)) return [];
  const names = new Set<string>();
  const products: PreviewProduct[] = [];
  for (const item of value.slice(0, 30)) {
    if (!item || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 90);
    const key = normalize(name);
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

export function matchWebsiteProducts(products: PreviewProduct[], links: WebsiteLink[], source: string, excerpt: string) {
  const site = websiteSource(source);
  if (!site) return [];
  const visibleNames = ' ' + normalize(excerpt) + ' ';
  const candidates = links.flatMap(link => {
    const url = websiteSource(link.url);
    if (!url || url.origin !== site.origin || (url.pathname === '/' && !url.search)) return [];
    const slug = url.pathname.split('/').filter(Boolean).at(-1) || '';
    return [{label: normalize(link.label), slug: normalize(slug), url: url.href}];
  });
  return products.flatMap(product => {
    const name = normalize(product.name);
    const match = candidates.find(link => link.label === name || link.slug === name);
    return match || visibleNames.includes(' ' + name + ' ') ? [{...product, url: match?.url ?? null}] : [];
  });
}
