import {galleryEndpoint, productGalleryLimit} from './product-gallery';

export type ProductPhotoAsset = {url: string; thumbnailUrl?: string};
export type ProductCard = {name: string; url: string; photo?: ProductPhotoAsset;
  photoGallery?: {href: string; count: number; limited: boolean}};
export type GalleryPhoto = ProductPhotoAsset & {alt?: string};
export type GalleryCard = {name: string; url: string; photos: GalleryPhoto[]};
export type MessageMedia = {product_cards?: ProductCard[]; gallery_cards?: GalleryCard[]};

export const maxProductCards = 8;
export const visibleProductCards = 3;
export const maxGalleryPhotos = 3;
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
    const href = galleryEndpoint(raw.photoGallery?.href);
    if(href&&new URL(href,'https://halodesk.invalid').searchParams.get('product')!==url){
      cards.push({name,url});continue;
    }
    const count = raw.photoGallery?.count;
    const photoGallery = href && Number.isInteger(count) && count > 1 && count <= productGalleryLimit
      ? {href, count, limited: raw.photoGallery.limited === true} : undefined;
    cards.push({name, url, ...(photo ? {photo} : {}), ...(photoGallery ? {photoGallery} : {})});
  }
  return cards;
}

export function normalizeGalleryPhotos(value: unknown): GalleryPhoto[] {
  if (!Array.isArray(value)) return [];
  const photos: GalleryPhoto[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, 24)) {
    const photo = normalizeProductPhoto(raw);
    if (!photo || seen.has(photo.url)) continue;
    const alt = typeof raw.alt === 'string' ? raw.alt.replace(/[\p{Cc}<>]/gu, ' ').trim().slice(0, 160) : '';
    photos.push({...photo, ...(alt ? {alt} : {})});
    seen.add(photo.url);
    if (photos.length === maxGalleryPhotos) break;
  }
  return photos;
}

export function normalizeGalleryCards(value: unknown): GalleryCard[] {
  if (!Array.isArray(value)) return [];
  const galleries: GalleryCard[] = [];
  const seen = new Set<string>();
  let remaining = maxGalleryPhotos;
  for (const raw of value.slice(0, maxGalleryPhotos)) {
    if (!raw || typeof raw.name !== 'string') continue;
    const url = publicUrl(raw.url)?.href;
    const name = raw.name.replace(/[\p{Cc}<>]/gu, ' ').trim().slice(0, 90);
    const photos = normalizeGalleryPhotos(raw.photos).filter(photo=>!seen.has(photo.url)).slice(0, remaining);
    if (!url || !name || !photos.length) continue;
    galleries.push({name, url, photos});
    for (const photo of photos) seen.add(photo.url);
    remaining -= photos.length;
    if (!remaining) break;
  }
  return galleries;
}

export function storeMessageMedia(content: string, media?: MessageMedia): string {
  const products = normalizeProductCards(media?.product_cards);
  const galleries = normalizeGalleryCards(media?.gallery_cards);
  // Keep the original array format for product-only messages.
  if (galleries.length) return content + storageMarker + JSON.stringify({product_cards: products, gallery_cards: galleries});
  return products.length ? content + storageMarker + JSON.stringify(products) : content;
}

export function splitMessageMedia(content: string): {text: string; cards: ProductCard[]; galleries: GalleryCard[]} {
  const at = content.lastIndexOf(storageMarker);
  if (at < 0) return {text: content, cards: [], galleries: []};
  const text = content.slice(0, at);
  const encoded = content.slice(at + storageMarker.length);
  if (encoded.length <= 45_000) {
    try {
      const payload = JSON.parse(encoded);
      return {
        text,
        cards: normalizeProductCards(Array.isArray(payload) ? payload : payload?.product_cards),
        galleries: normalizeGalleryCards(payload?.gallery_cards),
      };
    } catch {
      // An unreadable attachment should not hide the rest of the message.
    }
  }
  return {text, cards: [], galleries: []};
}

/** Keep the public message body readable while restoring saved attachments. */
export function messageWithMedia<T extends {role: string; content: string}>(message: T): T & MessageMedia {
  if (message.role !== 'assistant') return message;
  const {text, cards, galleries} = splitMessageMedia(message.content);
  return {...message, content: text, ...(cards.length ? {product_cards: cards} : {}),
    ...(galleries.length ? {gallery_cards: galleries} : {})};
}

export function productCardPhoto(card: ProductCard, single: boolean): string | undefined {
  // Use only a thumbnail actually supplied by the source; never synthesize transform URLs.
  void single;
  return card.photo?.thumbnailUrl ?? card.photo?.url;
}
