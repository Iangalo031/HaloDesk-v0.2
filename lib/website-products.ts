import type {CheerioAPI} from 'cheerio';
import {catalogKey, catalogUrl, isProductUrl, productUrlKey, type PreviewProduct, type PreviewVariant, type WebsiteObservation} from './preview-catalog';
import {productPhotoUrl, type ProductPhotoAsset} from './product-media';
import {productGallery, type ProductGalleryPhoto} from './product-gallery';
import {websiteProductStatePhotos} from './website-product-state';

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

export function resolvePhoto(value: unknown, page: URL): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > 1_024) return null;
  try {
    return productPhotoUrl(new URL(value, page).href);
  } catch {
    return null;
  }
}

function structuredPhotos(value: unknown, page: URL): ProductGalleryPhoto[] {
  return asList(value).slice(0, 128).flatMap(entry => {
    const image = asRecord(entry);
    const url = resolvePhoto(entry, page) ?? resolvePhoto(image.contentUrl, page) ?? resolvePhoto(image.url, page);
    if (!url) return [];
    const thumbnailUrl = resolvePhoto(image.thumbnailUrl, page);
    const alt = text(image.caption || image.name, 160);
    return [{url, ...(thumbnailUrl && thumbnailUrl !== url ? {thumbnailUrl} : {}), ...(alt ? {alt} : {})}];
  });
}

export function responsivePhotos(srcset: string | undefined, page: URL) {
  if (!srcset || srcset.length > 12_000) return [];
  return [...srcset.matchAll(/(?:^|,\s*)(\S+)\s+(\d{1,5})w\s*(?=,|$)/g)]
    .slice(0, 24)
    .flatMap(match => {
      const url = resolvePhoto(match[1], page);
      return url && Number(match[2]) >= 40 ? [{url, width: Number(match[2])}] : [];
    })
    .sort((a, b) => a.width - b.width);
}

export function readProductPhoto(
  image: {attr(name: string): string | undefined},
  page: URL,
  known?: ProductPhotoAsset,
): ProductPhotoAsset | undefined {
  if (['width', 'height'].some(attr => {
    const size = Number(image.attr(attr));
    return size > 0 && size < 16;
  })) return;
  const responsive = responsivePhotos(image.attr('data-srcset') || image.attr('srcset'), page);
  const primary = resolvePhoto(image.attr('data-src'), page) ?? resolvePhoto(image.attr('src'), page);
  if (known && primary !== known.url && !responsive.some(candidate => candidate.url === known.url)) return;
  const url = known?.url ?? primary ?? responsive.at(-1)?.url;
  if (!url) return;
  const thumbnailUrl = known?.thumbnailUrl ?? responsive.find(candidate => candidate.width >= 160 && candidate.width <= 360)?.url;
  return {url, ...(thumbnailUrl && thumbnailUrl !== url ? {thumbnailUrl} : {})};
}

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
  const sku = text(item.sku, 64);
  const size = text(item.size, 40) || text(asRecord(item.size).name, 40) || null;
  const color = text(item.color, 50) || null;
  const offers = asList(item.offers).slice(0, 20).map(asRecord).filter(offer => hasType(offer, 'Offer'));
  const prices = offers.map(offer => listedPrice(offer, source.checkedAt));
  const firstPrice = prices[0];
  const price = firstPrice && prices.every(value => value?.amount === firstPrice.amount && value.currency === firstPrice.currency) ? firstPrice : null;
  const stock = offers.map(offer => isCurrent(offer.availabilityEnds, source.checkedAt) && hasStarted(offer.availabilityStarts, source.checkedAt) ? stockValues.get(typeName(offer.availability)) ?? null : null);
  const availability = stock.length && stock.every(value => value === stock[0]) ? stock[0] : null;
  const photo = structuredPhotos(item.image, page)[0];
  if (!size && !color && !price && !availability && !sku) return null;
  return {size, color, price, stock: availability, url: catalogUrl(item.url, page)?.href ?? (offers.length === 1 ? catalogUrl(offers[0].url, page)?.href ?? null : null), source,
    ...(sku?{sku}:{}), ...(photo?{photo}:{})};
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
        const entries = group ? asList(item.hasVariant).slice(0, 24).map(asRecord) : [];
        const images = itemUrl || catalogKey(heading) === catalogKey(name) ? [
          ...structuredPhotos(item.image, page).map(photo => ({...photo, ...(text(item.color, 50) ? {colors:[text(item.color, 50)]} : {})})),
          ...entries.flatMap(variant => structuredPhotos(variant.image, page).map(photo => ({...photo,
            ...(text(variant.color,50) ? {colors:[text(variant.color,50)]} : {}),
            ...(text(variant.sku,64) ? {skus:[text(variant.sku,64)]} : {}),
          }))),
        ] : [];
        const gallery = productGallery(images, source, asList(item.image).length > 128 ||
          (group && asList(item.hasVariant).length > 24) || entries.some(variant => asList(variant.image).length > 128),url.href);
        const photo = gallery?.photos[0];
        const sku = text(item.sku,64);
        products.push({
          name, url: url.href, category: text(item.category, 70), description: text(item.description, 240), variants,
          ...(sku?{sku}:{}),
          ...(photo ? {photo: {...photo, source}} : {}),
          ...(gallery ? {gallery} : {}),
        });
      }
    }
    for (const key of ['@graph', 'itemListElement', 'item', 'mainEntity']) visit(item[key], depth + 1);
  }
  for (const node of nodes) visit(node);
  return products;
}

const optionLabels = {
  sizes: /^(?:(?:select|choose) (?:a |your )?)?(?:size|sizes|sukat)(?:\s*[:(]|$)/i,
  colors: /^(?:(?:select|choose) (?:a |your )?)?(?:colou?rs?|kulay)(?:\s*[:(]|$)/i,
};
const chartLabel = /\b(?:size|sizing|measurement) (?:chart|guide)\b/i;

/** Read the site's product controls before the general text extractor removes buttons and forms. */
export function websiteProductPage($: CheerioAPI, page: URL, checkedAt: string, structured: PreviewProduct[]): PreviewProduct | null {
  const url = catalogUrl(page.href, page);
  if (!url) return null;
  const pageKey = productUrlKey(url.href, page);
  if (!isProductUrl(url) && !structured.some(product => productUrlKey(product.url, page) === pageKey)) return null;
  const scope = ($('main').length ? $('main').first() : $('body')).clone();
  const mediaScope = scope.clone();
  mediaScope.find('script,style,noscript,template,nav,header,footer').remove();
  scope.find('script,style,noscript,template,nav,header,footer,[hidden],[inert],[aria-hidden="true"]').remove();
  scope.find('[style]').filter((_i, node) => /(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test($(node).attr('style') ?? '')).remove();
  const name = text(scope.find('h1').first().text(), 90);
  if (!name) return null;
  const structuredProduct = structured.find(product => catalogKey(product.name) === catalogKey(name) &&
    productUrlKey(product.url, page) === pageKey);
  if (!structuredProduct && !isProductUrl(url)) return null;

  function options(axis: keyof typeof optionLabels) {
    const groups: Map<string, string>[] = [];
    function record(labels: (string | undefined)[]) {
      const choices = new Map<string, string>();
      for (const label of labels) {
        const value = text(label?.replace(/^(?:choose|select)\s+/i, ''), 48);
        const key = catalogKey(value);
        if (!key || optionLabels[axis].test(value) || /^(?:please |pick |choose |select |default$)/i.test(value)) continue;
        if (choices.size < 24 && !choices.has(key)) choices.set(key, value);
      }
      if (choices.size) groups.push(choices);
    }
    scope.find('select').slice(0, 40).each((_index, node) => {
      const select = $(node);
      const label = scope.find('label[for]').filter((_i, el) => !!select.attr('id') && $(el).attr('for') === select.attr('id')).first().text();
      const wrappingLabel = select.closest('label').clone();
      wrappingLabel.find('select').remove();
      const labels = [select.attr('aria-label'), label, wrappingLabel.text(), select.attr('name')];
      if (labels.some(value => optionLabels[axis].test(text(value, 80)))) {
        record(select.find('option').slice(0, 48).toArray().filter(option => $(option).attr('value') !== '').map(option => $(option).text()));
      }
    });
    scope.find('fieldset,[role="group"],[role="radiogroup"]').slice(0, 40).each((_index, node) => {
      const group = $(node);
      const label = group.attr('aria-label') || group.children('legend').first().text();
      if (!optionLabels[axis].test(text(label, 80))) return;
      const values: (string | undefined)[] = [];
      group.find('button[type="button"],button[aria-pressed],[role="radio"]').slice(0, 48).each((_i, choice) => {
        const control = $(choice);
        if (control.attr('value') !== '') values.push(control.attr('aria-label') || control.text());
      });
      const radioIds = new Set(group.find('input[type="radio"][id]').map((_i, radio) => $(radio).attr('id')).get());
      group.find('label').slice(0, 48).each((_i, choice) => {
        const label = $(choice);
        const id = label.attr('for');
        if (label.find('input[type="radio"]').length || (id && radioIds.has(id))) values.push(label.text());
      });
      record(values);
    });
    const first = groups[0];
    // Repeated controls can belong to a related product. Only keep a consistent set.
    if (!first || groups.some(group => group.size !== first.size || [...group.keys()].some(key => !first.has(key)))) return [];
    return [...first.values()];
  }

  let measurements: string | null = null;
  scope.find('table').each((_index, node) => {
    if (measurements) return;
    const table = $(node);
    const disclosure = table.closest('details');
    const label = text(table.children('caption').text() || table.attr('aria-label') || disclosure.children('summary').text(), 160);
    if (!chartLabel.test(label)) return;
    const rows = table.find('tr').slice(0, 24).map((_i, row) =>
      $(row).find('th,td').slice(0, 9).map((_j, cell) => text($(cell).text(), 64)).get().join(' | ')
    ).get().filter(Boolean);
    if (rows.length > 1 && rows.slice(1).some(row => /\d/.test(row))) {
      const guide = text(disclosure.children('p').first().text(), 200);
      measurements = [label, guide, ...rows].filter(Boolean).join('\n').slice(0, 2_400);
    }
  });
  const chartVisible = !!measurements || scope.find('button,summary,a').toArray().some(node =>
    chartLabel.test(text($(node).attr('aria-label') || $(node).text(), 160)));
  const sizes = options('sizes');
  const colors = options('colors');
  const hasPurchaseControl = scope.find('button').toArray().some(node => /^(?:add to (?:cart|bag)|buy now)$/i.test(text($(node).text(), 60)));

  // Match a gallery photo to the heading or a product media region. General
  // page banners and recommendation cards are poor evidence for an item photo.
  const gallerySelector = '[data-product-gallery],[data-product-media],.product-gallery,.product__media-wrapper';
  const relatedSelector = '[data-product-card],.product-card,.related-products,[data-related-products],[data-recommendations],aside';
  const nameKey = catalogKey(name);
  const images = mediaScope.find('img').slice(0, 256).toArray().filter(node => {
    const image = $(node);
    if (image.closest(relatedSelector).length) return false;
    const link = catalogUrl(image.closest('a[href]').attr('href'), page);
    if (link && isProductUrl(link) && productUrlKey(link.href, page) !== pageKey) return false;
    const alt = catalogKey(image.attr('alt') ?? '');
    if (/\b(?:size chart|sizing guide|logo|payment|badge|banner)\b/.test(alt)) return false;
    const trustedRegion = image.closest(gallerySelector).length > 0;
    if (!trustedRegion && image.closest('[hidden],[inert],[aria-hidden="true"]').length) return false;
    return alt === nameKey || alt.startsWith(nameKey+' in ') ||
      ['front','back','side','detail','view'].some(angle => alt.startsWith(nameKey+' '+angle)) || trustedRegion;
  });
  let photo = structuredProduct?.photo;
  const colorPhotos: NonNullable<PreviewProduct['colorPhotos']> = [];
  const pairedColors=(node:typeof images[number])=>{
    const image=$(node),explicit=catalogKey(image.attr('data-color')??image.attr('data-variant-color')??'');
    const declared=colors.find(color=>catalogKey(color)===explicit);
    if(declared)return [declared];
    const alt=catalogKey(image.attr('alt')??''),prefix=nameKey+' in ';
    if(!alt.startsWith(prefix))return [];
    const rest=alt.slice(prefix.length);
    // Prefer "Light Yellow" over the shorter option "Light" on the same page.
    const matches=colors.filter(color=>rest===catalogKey(color)||rest.startsWith(catalogKey(color)+' '))
      .sort((a,b)=>catalogKey(b).length-catalogKey(a).length);
    return matches.length?[matches[0]]:[];
  };
  for (const color of colors) {
    const matched = images.filter(node => pairedColors(node).includes(color));
    const assets = matched.flatMap(node => readProductPhoto($(node),page) ?? []);
    if (assets.length) {
      colorPhotos.push({label:color,photo:assets[0],source:{url:url.href,checkedAt}});
    }
  }
  for (const node of images) {
    const asset = readProductPhoto($(node), page, photo);
    if (!asset) continue;
    photo = {...asset, source: {url: url.href, checkedAt}};
    break;
  }
  const state = websiteProductStatePhotos($,page,name);
  if (!photo && state.photos[0]) photo={...state.photos[0],source:{url:url.href,checkedAt}};
  if (!structuredProduct && !sizes.length && !colors.length && !chartVisible && !hasPurchaseControl && !photo) return null;
  const description = structuredProduct?.description ||
    text(scope.find('[itemprop="description"],[data-product-description],.product-description').first().text(),240);
  const gallery = productGallery([
    ...(structuredProduct?.gallery?.photos ?? []),
    ...(photo ? [photo] : []),
    ...state.photos,
    ...images.flatMap(node => {
      const image = $(node), asset = readProductPhoto(image,page);
      if (!asset) return [];
      const alt = text(image.attr('alt'),160), paired=pairedColors(node);
      return [{...asset, ...(alt ? {alt} : {}), ...(paired.length ? {colors:paired} : {})}];
    }),
  ], {url:url.href,checkedAt}, structuredProduct?.gallery?.limited || state.limited || mediaScope.find('img').length > 256,url.href);
  for(const color of colors) {
    if(colorPhotos.some(item=>catalogKey(item.label)===catalogKey(color)))continue;
    const asset=gallery?.photos.find(image=>image.colors?.some(label=>catalogKey(label)===catalogKey(color)));
    if(asset)colorPhotos.push({label:color,photo:{url:asset.url,...(asset.thumbnailUrl?{thumbnailUrl:asset.thumbnailUrl}:{})},source:{url:url.href,checkedAt}});
  }

  return {
    name,
    url: url.href,
    category: structuredProduct?.category ?? '',
    description,
    ...(structuredProduct?.sku ? {sku:structuredProduct.sku} : {}),
    ...(structuredProduct?.variants?.length ? {variants: structuredProduct.variants} : {}),
    ...(photo ? {photo} : {}),
    ...(colorPhotos.length ? {colorPhotos} : {}),
    ...(gallery ? {gallery} : {}),
    details: {
      source: {url: url.href, checkedAt},
      sizes,
      colors,
      ...(chartVisible ? {sizeChart: {measurements}} : {}),
    },
  };
}
