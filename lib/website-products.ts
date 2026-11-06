import {catalogKey, catalogUrl, isProductUrl, type PreviewProduct, type PreviewVariant, type WebsiteObservation} from './preview-catalog';

const currencies = new Set(Intl.supportedValuesOf('currency'));
const stockValues = new Map<string, PreviewVariant['stock']>([
  ['InStock', 'in_stock'], ['OutOfStock', 'out_of_stock'], ['SoldOut', 'out_of_stock'],
  ['PreOrder', 'preorder'], ['BackOrder', 'backorder'],
]);
const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const asList = (value: unknown): unknown[] => Array.isArray(value) ? value : value == null ? [] : [value];
const text = (value: unknown, limit: number) => typeof value === 'string' ? value.replace(/[\p{Cc}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, limit) : '';
const typeName = (value: unknown) => typeof value === 'string' ? value.replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, '') : '';
const hasType = (item: Record<string, unknown>, type: string) => asList(item['@type']).some(value => typeName(value) === type);

function isCurrent(end: unknown, checkedAt: string) {
  if (end == null) return true;
  if (typeof end !== 'string' || !/^\d{4}-\d\d-\d\d(?:T|$)/.test(end)) return false;
  const timestamp = Date.parse(end.length === 10 ? `${end}T23:59:59.999Z` : end);
  return timestamp >= Date.parse(checkedAt);
}

function hasStarted(start: unknown, checkedAt: string) {
  if (start == null) return true;
  return typeof start === 'string' && /^\d{4}-\d\d-\d\d(?:T|$)/.test(start) && Date.parse(start) <= Date.parse(checkedAt);
}

function listedPrice(offer: Record<string, unknown>, checkedAt: string) {
  const raw = offer.price;
  const currency = typeof offer.priceCurrency === 'string' ? offer.priceCurrency.trim().toUpperCase() : '';
  if (!currencies.has(currency) || !isCurrent(offer.priceValidUntil, checkedAt)) return null;
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !/^\d{1,8}(?:\.\d{1,3})?$/.test(raw.trim()))) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount >= 0 && amount < 100_000_000 && Math.round(amount * 1000) / 1000 === amount ? {amount, currency} : null;
}

function readVariant(item: Record<string, unknown>, page: URL, source: WebsiteObservation): PreviewVariant | null {
  if (!hasType(item, 'Product')) return null;
  const size = text(item.size, 40) || text(asRecord(item.size).name, 40) || null;
  const color = text(item.color, 50) || null;
  const offers = asList(item.offers).slice(0, 20).map(asRecord).filter(offer => hasType(offer, 'Offer'));
  const prices = offers.map(offer => listedPrice(offer, source.checkedAt));
  const firstPrice = prices[0];
  const price = firstPrice && prices.every(value => value?.amount === firstPrice.amount && value.currency === firstPrice.currency) ? firstPrice : null;
  const stock = offers.map(offer => isCurrent(offer.availabilityEnds, source.checkedAt) && hasStarted(offer.availabilityStarts, source.checkedAt) ? stockValues.get(typeName(offer.availability)) ?? null : null);
  const availability = stock.length && stock.every(value => value === stock[0]) ? stock[0] : null;
  if (!size && !color && !price && !availability) return null;
  return {size, color, price, stock: availability, url: catalogUrl(item.url, page)?.href ?? (offers.length === 1 ? catalogUrl(offers[0].url, page)?.href ?? null : null), source};
}

// Read product and offer fields together. Flat page text does not prove a size, price or stock combination.
export function websiteProductData(nodes: unknown[], page: URL, checkedAt: string, heading: string) {
  const products: PreviewProduct[] = [];
  const source = {url: catalogUrl(page.href, page)?.href ?? page.origin + page.pathname, checkedAt};
  function visit(node: unknown, depth = 0) {
    if (depth > 6 || products.length >= 48) return;
    if (Array.isArray(node)) {
      for (const child of node.slice(0, 100)) visit(child, depth + 1);
      return;
    }
    const item = asRecord(node);
    const group = hasType(item, 'ProductGroup');
    if (group || hasType(item, 'Product')) {
      const name = text(item.name, 90);
      const itemUrl = catalogUrl(item.url, page);
      const detailPage = isProductUrl(page) || (page.pathname !== '/' && catalogKey(heading) === catalogKey(name));
      const url = itemUrl ?? (detailPage ? catalogUrl(page.href, page) : null);
      if (name && url && (url.pathname !== '/' || url.search)) {
        const variants = (group ? asList(item.hasVariant).slice(0, 24).map(asRecord) : [item])
          .flatMap(value => readVariant(value, page, source) ?? []);
        products.push({name, url: url.href, category: text(item.category, 70), description: text(item.description, 240), variants});
      }
    }
    for (const key of ['@graph', 'itemListElement', 'item', 'mainEntity']) visit(item[key], depth + 1);
  }
  for (const node of nodes) visit(node);
  return products;
}
