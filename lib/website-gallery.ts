import type {CheerioAPI} from 'cheerio';
import {isProductUrl} from './preview-catalog';
import {normalizeGalleryPhotos, type GalleryPhoto} from './product-media';
import {resolvePhoto, responsivePhotos} from './website-products';

export const galleryPageHint = /\b(?:galler(?:y|ies)|portfolio|work samples|our work|lookbook|project photos)\b/i;
const galleryRegion = '[data-gallery],[data-hook*="gallery" i],[data-testid*="gallery" i],[aria-label*="gallery" i],.gallery,.photo-gallery,.portfolio-gallery';
const excludedRegion = 'header,footer,nav,aside,template,[hidden],[inert],[aria-hidden="true"],[data-product-card],.product-card';
const galleryCategory = /^(?:beauty|bridal|creative|editorial|events|head[ -]?shots|photo[ -]?shoots|portraits)$/i;

/** Match portfolio navigation and category pages even when their label is just “Beauty”. */
export function websiteGalleryPage(label: string, pathname: string) {
  const slug = pathname.split('/').filter(Boolean).at(-1)?.replace(/[-_]+/g, ' ') ?? '';
  const title = label.split('|', 1)[0].trim();
  return galleryPageHint.test(title + ' ' + pathname.replace(/[-_/]/g, ' ')) ||
    galleryCategory.test(title) || galleryCategory.test(slug);
}

/** Read photographs attached to a work gallery, excluding ordinary page graphics. */
export function readWebsiteGallery($: CheerioAPI, page: URL, title: string): GalleryPhoto[] {
  if (isProductUrl(page)) return [];
  const scope = $('main').length ? $('main').first() : $('body');
  const namedGallery = galleryPageHint.test(title + ' ' + page.pathname.replace(/[-_/]/g, ' '));
  const inPortfolio = websiteGalleryPage(title, page.pathname);
  const hasGalleryRegion = scope.is(galleryRegion) || scope.find(galleryRegion).toArray().some(node =>
    !$(node).closest(excludedRegion).length && $(node).find('img').length > 0);
  const photos: GalleryPhoto[] = [];
  let foundRegion = false;
  for (const node of scope.find('img').slice(0, 160).toArray()) {
    const image = $(node);
    if (image.closest(excludedRegion).length) continue;
    const inGallery = image.closest(galleryRegion).length > 0;
    if (!inGallery && (hasGalleryRegion || !inPortfolio)) continue;
    const alt = image.attr('alt')?.trim() || image.closest('figure').find('figcaption').first().text().trim();
    if (/\b(?:logo|favicon|avatar|icon|placeholder|tracking pixel)\b/i.test(alt)) continue;
    if (['width', 'height'].some(key => {
      const size = Number(image.attr(key));
      return size > 0 && size < 64;
    })) continue;
    const versions = responsivePhotos(image.attr('data-srcset') ?? image.attr('srcset'), page);
    const url = resolvePhoto(image.attr('data-src'), page) ?? resolvePhoto(image.attr('src'), page) ?? versions.at(-1)?.url;
    if (!url) continue;
    const thumbnailUrl = versions.find(version => version.width >= 240)?.url;
    photos.push({url, ...(thumbnailUrl ? {thumbnailUrl} : {}), ...(alt ? {alt} : {})});
    if (inGallery) foundRegion = true;
    if (photos.length >= 24) break;
  }
  const reviewed = normalizeGalleryPhotos(photos);
  // A category title by itself does not make a single decorative image a gallery.
  return foundRegion || namedGallery || reviewed.length >= 2 ? reviewed : [];
}
