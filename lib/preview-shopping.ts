import {catalogKey, catalogUrl, websiteSource, type PreviewProduct, type PreviewVariant, type WebsiteLink} from './preview-catalog';

export const shoppingActions = ['browse', 'find', 'availability', 'price', 'cheapest', 'bestsellers'] as const;
type ShoppingAction = typeof shoppingActions[number];
export type ShoppingContext = {
  action: ShoppingAction;
  query: string | null;
  size: string | null;
  color: string | null;
  productIds: number[];
};

const sizes: Record<string, string> = {
  'extra small': 'XS', xs: 'XS', small: 'S', s: 'S', medium: 'M', m: 'M', large: 'L', l: 'L',
  'extra large': 'XL', xl: 'XL', xxl: '2XL', '2xl': '2XL', xxxl: '3XL', '3xl': '3XL',
};
const colors: Record<string, string> = {
  itim: 'black', puti: 'white', pula: 'red', asul: 'blue', berde: 'green',
  dilaw: 'yellow', lila: 'purple', abo: 'gray', grey: 'gray', kulayabo: 'gray',
};
const option = (value: unknown) => typeof value === 'string' ? catalogKey(value.slice(0, 70)) || null : null;
const sizeKey = (value: string) => {
  const alias = Object.hasOwn(sizes, value) ? sizes[value] : null;
  const [name, abbreviation, extra] = value.split(' ');
  return alias ?? (!extra && abbreviation && Object.hasOwn(sizes, name) && sizes[name] === sizes[abbreviation] ? sizes[name] : value);
};
const colorKey = (value: string) => Object.hasOwn(colors, value) ? colors[value] : value;
const choiceRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
const sameSize = (value: string | null, size: string) => value !== null && sizeKey(catalogKey(value)) === sizeKey(size);
const sameColor = (value: string | null, color: string) => value !== null && colorKey(catalogKey(value)) === colorKey(color);

function productIds(value: unknown, length: number) {
  return Array.isArray(value) ? [...new Set<number>(value.filter(id => Number.isSafeInteger(id) && id >= 0 && id < length))] : [];
}

function explicitSize(message: string) {
  const full = message.match(/\b(?:extra (?:small|large)|small|medium|large|[23]xl|x{1,3}l|xs)\b/i);
  const letter = message.match(/(?:\bsize\s+|^\s*)([sml])(?:\s+(?:po|sana|pala))?\s*[.?!]*$/i) ?? message.match(/\bsize\s+([sml])\b/i);
  return option(full?.[0] ?? letter?.[1]);
}

const basicColors = ['black', 'white', 'red', 'blue', 'green', 'yellow', 'purple', 'pink', 'brown', 'orange', 'gray', 'beige', 'navy', 'cream', ...Object.keys(colors)];
function explicitColor(message: string, catalog: PreviewProduct[]) {
  const options = new Set([...basicColors, ...catalog.flatMap(product => (product.variants ?? []).flatMap(variant => option(variant.color) ?? []))]);
  const phrase = ` ${catalogKey(message)} `;
  return [...options].sort((a, b) => b.length - a.length).find(value => phrase.includes(` ${value} `)) ?? null;
}

function lexicalMatches(query: string | null, catalog: PreviewProduct[]) {
  if (!query) return [];
  const tokens = (value: string) => catalogKey(value).split(' ').map(word => word.length > 3 ? word.replace(/s$/, '') : word);
  const terms = tokens(query).filter(word => word.length > 1);
  if (!terms.length) return [];
  return catalog.flatMap((product, id) => {
    const words = new Set(tokens([product.name, product.category, product.description].join(' ')));
    return terms.every(term => words.has(term)) ? [id] : [];
  });
}

function isShortRefinement(message: string, size: string | null, color: string | null) {
  const query = catalogKey(message);
  if (/^(?:alin(?: d[iy]an| dito)? (?:ang )?mas mura|ano (?:ang )?mas mura|which (?:one )?is cheaper|which is the cheapest|how much(?: is (?:it|that))?|magkano(?: (?:po|ito|yan|iyan))?|price(?: please)?)(?: po)?$/.test(query)) return true;
  if (!size && !color) return false;
  const remaining = ` ${query} `.replace(` ${size || '--'} `, ' ').replace(` ${color || '--'} `, ' ').trim();
  return remaining.split(' ').every(word => ['', 'size', 'color', 'kulay', 'in', 'and', 'at', 'na', 'po', 'sana', 'pala', 'please', 'lang', 'meron', 'may', 'ba', 'kayo', 'naman'].includes(word));
}

export function planShopping(message: string, raw: unknown, selectedIds: unknown, catalog: PreviewProduct[], previous: ShoppingContext | null) {
  const plan = choiceRecord(raw);
  const requestedSize = explicitSize(message);
  const requestedColor = explicitColor(message, catalog);
  const localRefinement = !!previous && isShortRefinement(message, requestedSize, requestedColor);
  const comparison = localRefinement && /\b(?:mas mura|cheaper|cheapest)\b/i.test(message);
  const priceFollowUp = localRefinement && /\b(?:magkano|how much|price)\b/i.test(message);
  const bestseller = /\b(?:best ?sellers?|best selling|pinaka ?mabenta)\b/i.test(catalogKey(message));
  const priorTask = localRefinement && previous && ['availability', 'price', 'cheapest'].includes(previous.action) ? previous.action : null;
  const action = comparison ? 'cheapest' : priceFollowUp ? 'price' : bestseller ? 'bestsellers' :
    priorTask ?? shoppingActions.find(value => value === plan.action) ?? (localRefinement ? 'find' : null);
  if (!action) return null;
  const stated = ` ${catalogKey(message)} `;
  const newQuery = option(plan.query);
  const changedProduct = newQuery && newQuery !== previous?.query && stated.includes(` ${newQuery} `);
  const keepContext = action !== 'bestsellers' && action !== 'browse' && !!previous && (localRefinement || (plan.mode === 'refine' && !changedProduct));
  const query = keepContext ? previous.query : newQuery;
  const verifiedOption = (value: unknown) => {
    const normalized = option(value);
    return normalized && stated.includes(` ${normalized} `) ? normalized : null;
  };
  const size = requestedSize ?? verifiedOption(plan.size) ?? (keepContext ? previous.size : null);
  const color = requestedColor ?? verifiedOption(plan.color) ?? (keepContext ? previous.color : null);
  const lexical = lexicalMatches(query, catalog);
  const selected = productIds(selectedIds, catalog.length);
  const ids = action === 'bestsellers' ? catalog.flatMap((product, id) => product.bestseller && (!query || lexical.includes(id)) ? [id] : []) :
    keepContext ? productIds(previous.productIds, catalog.length) : lexical.length ? lexical :
    action === 'browse' && !selected.length ? catalog.map((_, id) => id) : selected;
  return {action, context: {action, query, size, color, productIds: ids} satisfies ShoppingContext};
}

function priceText(price: NonNullable<PreviewVariant['price']>) {
  return new Intl.NumberFormat(price.currency === 'PHP' ? 'en-PH' : 'en-US', {style: 'currency', currency: price.currency, currencyDisplay: price.currency === 'PHP' ? 'symbol' : 'code', maximumFractionDigits: 3}).format(price.amount);
}

type ProductOption = {product: PreviewProduct; variant: PreviewVariant | null};
const optionLabel = (variant: PreviewVariant | null) => [variant?.size, variant?.color].filter(Boolean).join(' / ');

export function shoppingReply(action: ShoppingAction, context: ShoppingContext, catalog: PreviewProduct[], source: unknown, filipino: boolean) {
  const site = websiteSource(source);
  const links: WebsiteLink[] = [];
  const products = context.productIds.map(id => catalog[id]);
  const {size, color} = context;
  const filters = [size && sizeKey(size), color && colorKey(color)].filter(Boolean).join(' + ');
  const addLink = (label: string, value: string | null) => {
    const url = site && catalogUrl(value, site);
    if (url && !links.some(link => link.url === url.href) && links.length < 4) links.push({label, url: url.href});
  };
  const homeLink = () => addLink(filipino ? 'Bisitahin ang website' : 'Visit the website', site?.origin ?? null);
  const siteSnapshot = (times: string[]) => {
    const checkedAt = times.filter(time => Number.isFinite(Date.parse(time))).sort().at(0);
    return checkedAt ? `\n\nWebsite snapshot · ${checkedAt.slice(0, 16).replace('T', ' ')} UTC` : '';
  };

  if (action === 'bestsellers') {
    const listed = products.filter(product => product.bestseller).slice(0, 3);
    for (const product of listed) addLink(product.name, product.url);
    if (!links.length) homeLink();
    return {links, reply: listed.length
      ? (filipino ? 'Ito po ang may Bestseller badge sa website. Para sa sales ranking, kailangang i-check sa store.' : 'The website labels these products as bestsellers. Check with the store for its sales ranking.') + '\n' + listed.map(product => `• ${product.name}`).join('\n') + siteSnapshot(listed.flatMap(product => product.bestseller?.checkedAt ?? []))
      : filipino ? 'Wala po akong nakitang Bestseller badge o sales ranking sa na-review na catalog. Puwede ko kayong tulungang maghanap ayon sa item na gusto ninyo.' : 'The reviewed catalog has no confirmed bestseller badge or sales ranking. I can help find products based on what you are looking for.'};
  }

  const wantsPrice = action === 'price' || action === 'cheapest';
  const wantsStock = action === 'availability';
  const matched = products.flatMap<ProductOption>(product => {
    const variants = (product.variants ?? []).filter(variant => (!size || sameSize(variant.size, size)) && (!color || sameColor(variant.color, color)));
    if (variants.length) return variants.map(variant => ({product, variant}));
    return filters ? [] : [{product, variant: null}];
  });
  if (!matched.length) {
    if (!products.length) {
      homeLink();
      return {links, reply: filipino ? 'Wala po akong nakitang tugma sa catalog na na-review ko. Puwede ninyong i-check ang buong catalog sa website.' : 'I did not find a match in the reviewed catalog. You can check the full catalog on the website.'};
    }
    const examples = products.slice(0, 3).map(product => {
      const near = (product.variants ?? []).find(variant => (size && sameSize(variant.size, size)) || (color && sameColor(variant.color, color)));
      addLink(product.name, near?.url ?? product.url);
      return `• ${product.name}${near && optionLabel(near) ? ` · ${optionLabel(near)}` : ''}`;
    });
    if (!links.length) homeLink();
    return {links, reply: (filipino
      ? `May mga related item po, pero hindi ko makumpirma ang ${filters} sa iisang variant. Heto ang product pages para ma-check ang options.`
      : `I found related products, but could not confirm ${filters} on the same variant. Check the product pages for options.`) + '\n' + examples.join('\n')};
  }

  const priced = matched.filter(row => row.variant?.price);
  const distinctPrices = new Set(priced.map(row => JSON.stringify([row.product.name, optionLabel(row.variant)])));
  const comparable = action === 'cheapest' && distinctPrices.size > 1 && new Set(priced.map(row => row.variant?.price?.currency)).size === 1;
  if (comparable) priced.sort((a, b) => a.variant!.price!.amount - b.variant!.price!.amount);
  const showVariants = !!filters || wantsStock || wantsPrice;
  const rows = comparable ? priced : showVariants ? matched : products.map(product => ({product, variant: null}));
  const seen = new Set<string>();
  const shown = rows.filter(({product, variant}) => {
    const key = JSON.stringify([product.name, optionLabel(variant), variant?.price, variant?.stock]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
  const stockLabels = filipino
    ? {in_stock: 'nakalistang may stock', out_of_stock: 'nakalistang out of stock', preorder: 'nakalistang preorder', backorder: 'nakalistang backorder'}
    : {in_stock: 'listed in stock', out_of_stock: 'listed out of stock', preorder: 'listed for preorder', backorder: 'listed for backorder'};
  const lines = shown.map(({product, variant}) => {
    addLink(product.name, variant?.url ?? product.url);
    const stock = variant?.stock && (wantsStock || wantsPrice) ? stockLabels[variant.stock]
      : wantsStock ? (filipino ? 'stock kailangang i-check' : 'stock unconfirmed') : '';
    const price = wantsPrice && variant?.price ? priceText(variant.price) : '';
    return '• ' + [product.name, optionLabel(variant) || product.category, price, stock].filter(Boolean).join(' · ');
  });
  if (links.length < shown.length) homeLink();

  const intro = comparable
    ? filipino ? 'Ito po ang mga nakalistang presyo ng tugmang options, mula sa pinakamababa.' : 'These matching options have comparable listed prices, starting with the lowest.'
    : filters ? (filipino ? `Ito po ang nakalista para sa ${filters}.` : `These are the options listed for ${filters}.`)
    : (filipino ? 'Heto po ang ilang halimbawa mula sa catalog:' : 'Here are a few examples from the catalog:');
  let priceNote = '';
  if (action === 'cheapest' && !comparable) {
    priceNote = filipino ? 'Kulang po ang presyo sa parehong currency para makumpara. I-check po ang product page.' : 'There are not enough prices in the same currency to compare. Check the product page.';
  } else if (action === 'price' && !priced.length) {
    priceNote = filipino ? 'Hindi ko po ma-confirm ang presyo para sa options na ito. I-check po ang product page.' : 'I could not confirm the price for these options. Check the product page.';
  }
  const checkNote = wantsStock ? (filipino ? 'I-check po ang product page para sa kasalukuyang stock.' : 'Check the product page for current stock.') : '';
  const snapshot = siteSnapshot(shown.flatMap(row => row.variant?.source.checkedAt ?? []));
  return {links, reply: [intro, lines.join('\n'), priceNote, checkNote].filter(Boolean).join('\n') + snapshot};
}
