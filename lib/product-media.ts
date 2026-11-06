export type ProductPhotoAsset = {url: string; thumbnailUrl?: string};
export type ProductCard = {name: string; url: string; photo?: ProductPhotoAsset};

export const maxProductCards = 8;
export const visibleProductCards = 3;
const storageMarker = '\n\nHaloDesk product cards v1 · ';

function publicUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 1_024 || /[\s<>\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (!/^[a-z0-9.-]+$/i.test(host) || !host.includes('.') || host.endsWith('.') ||
        /^\d+(?:\.\d+){3}$/.test(host) ||
        /\.(?:localhost|local|internal|lan|home|test|invalid|example|onion|corp|svc)$/i.test(host)) return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

/** This checks the address for display. The browser handles image decoding and load failures. */
export function productPhotoUrl(value: unknown): string | null {
  const url = publicUrl(value);
  if (!url || url.protocol !== 'https:' || url.pathname === '/' ||
      /\.(?:svgz?|html?|pdf|js|zip)$/i.test(url.pathname) ||
      /\/(?:logo|favicon|placeholder|spacer|blank|loading|pixel)(?:\.[^/]+)?$/i.test(url.pathname)) return null;
  return url.href;
}

export function normalizeProductPhoto(value: unknown): ProductPhotoAsset | undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<ProductPhotoAsset>;
  const url = productPhotoUrl(raw.url);
  if (!url) return;
  const thumbnailUrl = productPhotoUrl(raw.thumbnailUrl);
  return thumbnailUrl && thumbnailUrl !== url ? {url, thumbnailUrl} : {url};
}

export function normalizeProductCards(value: unknown): ProductCard[] {
  if (!Array.isArray(value)) return [];
  const cards: ProductCard[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, maxProductCards)) {
    if (!raw || typeof raw.name !== 'string') continue;
    const name = raw.name.replace(/[\p{Cc}<>]/gu, ' ').trim().slice(0, 90);
    const url = publicUrl(raw.url)?.href;
    if (!name || !url || seen.has(url)) continue;
    seen.add(url);
    const photo = normalizeProductPhoto(raw.photo);
    cards.push(photo ? {name, url, photo} : {name, url});
  }
  return cards;
}

export function storeProductCards(content: string, cards: unknown): string {
  const reviewed = normalizeProductCards(cards);
  return reviewed.length ? content + storageMarker + JSON.stringify(reviewed) : content;
}

export function splitProductCards(content: string): {text: string; cards: ProductCard[]} {
  const at = content.lastIndexOf(storageMarker);
  if (at < 0) return {text: content, cards: []};
  const text = content.slice(0, at);
  const encoded = content.slice(at + storageMarker.length);
  if (encoded.length <= 30_000) {
    try {
      return {text, cards: normalizeProductCards(JSON.parse(encoded))};
    } catch {
      // An unreadable attachment should not hide the rest of the message.
    }
  }
  return {text, cards: []};
}

/** Keep the public message body readable while restoring saved attachments. */
export function productMessage<T extends {role: string; content: string}>(message: T): T & {product_cards?: ProductCard[]} {
  if (message.role !== 'assistant') return message;
  const {text, cards} = splitProductCards(message.content);
  return {...message, content: text, ...(cards.length ? {product_cards: cards} : {})};
}

export function productCardPhoto(card: ProductCard, single: boolean): string | undefined {
  return single ? card.photo?.url : card.photo?.thumbnailUrl ?? card.photo?.url;
}
