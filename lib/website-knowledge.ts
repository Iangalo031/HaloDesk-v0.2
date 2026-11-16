import type {WebsiteBusinessPage} from './website-business';
import {validatePublicWebsiteUrl} from './website-safety';
import {normalizeGalleryPhotos, type GalleryPhoto} from './product-media';

export type WebsiteKnowledgePage = {url: string; title: string; text: string; galleryPhotos?: GalleryPhoto[]};
export type WebsitePassage = WebsiteKnowledgePage & {id: string};

export const websiteKnowledgePageLimit = 7;
export const syncedGalleryPageLimit = 6;
const maxPageText = 9_000;
const maxSourceText = 48_000;
const maxPassageText = 1_050;
const maxContextText = 48_000;
const space = (text: string) => text.replace(/[\u200B\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
const promptLike = /(?:\b(?:ignore|forget|override|disregard)\b.{0,55}\b(?:instruction|prompt|system|developer)s?\b|\b(?:system|developer) (?:message|prompt)\b|<\/?(?:system|developer|assistant|instructions)>)/i;

function sourceUrl(value: string) {
  try {
    const url = validatePublicWebsiteUrl(value);
    url.search = '';
    return url;
  } catch { return null; }
}

export function buildWebsiteKnowledge(pages: WebsiteBusinessPage[], startUrl: string, {includeExtraGalleries=false}={}): WebsiteKnowledgePage[] {
  const origin = sourceUrl(startUrl)?.origin;
  const sources: WebsiteKnowledgePage[] = [];
  const additionalGalleries: WebsiteKnowledgePage[] = [];
  const seen = new Set<string>();
  let galleryPages = 0;
  for (const page of pages) {
    const galleryOnly = sources.length >= websiteKnowledgePageLimit;
    if (galleryOnly && (!includeExtraGalleries || galleryPages >= syncedGalleryPageLimit)) break;
    const url = sourceUrl(page.url);
    if (!url || url.origin !== origin || seen.has(url.href)) continue;
    const galleryPhotos = !includeExtraGalleries || galleryPages < syncedGalleryPageLimit ? normalizeGalleryPhotos(page.galleryPhotos) : [];
    const text = galleryOnly ? '' : (page.knowledgeText ?? page.text).split('\n').map(space)
      .filter(line => line && !promptLike.test(line)).join('\n');
    if (text.length < 20 && !galleryPhotos.length) continue;
    seen.add(url.href);
    if (galleryPhotos.length) galleryPages++;
    (galleryOnly ? additionalGalleries : sources).push({
      url: url.href,
      title: space(page.title).slice(0, 140) || url.pathname,
      text: text.length >= 20 ? text : 'This page contains a work sample photo gallery.',
      ...(galleryPhotos.length ? {galleryPhotos} : {}),
    });
  }
  const pageBudget = Math.min(maxPageText, Math.floor(maxSourceText / Math.max(1, sources.length)));
  const textPages=sources.map(page => {
    if (page.text.length <= pageBudget) return page;
    // Preserve both introduction and trailing contact/policy details. Never present a gap as continuous prose.
    const tailBudget=Math.min(1800,Math.floor(pageBudget/3));
    const head=page.text.slice(0,pageBudget-tailBudget-40).trim();
    const tail=page.text.slice(-tailBudget).trim();
    return {...page,text:head+'\n[Source excerpt omitted]\n'+tail};
  });
  return [...textPages,...additionalGalleries];
}

export function retainWebsiteKnowledge(pages: WebsiteKnowledgePage[], excluded: unknown, excludedPhotos?: unknown) {
  const omitted = new Set(Array.isArray(excluded) ? excluded.filter(url => typeof url === 'string') : []);
  const textOnly = new Set(Array.isArray(excludedPhotos) ? excludedPhotos.filter(url => typeof url === 'string') : []);
  return pages.filter(page => !omitted.has(page.url)).map(page => {
    if (!textOnly.has(page.url)) return page;
    const {url,title,text} = page;
    return {url,title,text};
  });
}

function passagesFor(page: WebsiteKnowledgePage, index: number): WebsitePassage[] {
  const passages: WebsitePassage[] = [];
  let remaining = page.text;
  while (remaining) {
    let length = Math.min(remaining.length, maxPassageText);
    if (remaining.length > maxPassageText) {
      const window = remaining.slice(0, length);
      const boundary = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('? '));
      if (boundary >= 600) length = boundary + 1;
      else if (window.lastIndexOf(' ') >= 600) length = window.lastIndexOf(' ');
    }
    const text = space(remaining.slice(0, length));
    if (text.length >= 16) passages.push({...page, text, id: `W${index + 1}-${passages.length + 1}`});
    remaining = remaining.slice(length).trimStart();
  }
  return passages;
}

const stopwords = new Set('the and for from how what when who where why you your have can could does this that with will about not please any ang mga ito ano anong saan paano mayroon para ako kami kayo ninyo nyo ba kung po'.split(' '));
function terms(value: string) {
  return new Set(value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)?.filter(word => !stopwords.has(word))
    .map(word => word.length > 5 && word.endsWith('ies') ? word.slice(0, -3) + 'y' : word.length > 4 ? word.replace(/s$/, '') : word) ?? []);
}

export function websitePassages(pages: WebsiteKnowledgePage[], question: string, recentQuestions: string[] = [], contextBudget=maxContextText) {
  const candidates = pages.flatMap(passagesFor);
  if (candidates.reduce((sum, item) => sum + item.text.length, 0) <= contextBudget) return candidates;
  const asked = terms(question), history = terms(recentQuestions.slice(-2).join(' '));
  const ranked = candidates.map(item => {
    const title = terms(item.title), body = terms(item.text);
    let score = 0;
    for (const word of asked) score += (title.has(word) ? 3 : 0) + (body.has(word) ? 2 : 0);
    for (const word of history) if (body.has(word) || title.has(word)) score += 0.25;
    return {item, score};
  }).sort((a, b) => b.score - a.score);
  const selected = new Map<string, WebsitePassage>();
  let budget = contextBudget;
  const keep = (item: WebsitePassage | undefined) => {
    if (!item || selected.has(item.id) || item.text.length > budget) return;
    selected.set(item.id, item);
    budget -= item.text.length;
  };
  // Keep coverage across approved pages when the question and source use different languages.
  for (const page of pages) keep(ranked.find(entry => entry.item.url === page.url)?.item);
  for (const {item} of ranked) keep(item);
  return [...selected.values()];
}

