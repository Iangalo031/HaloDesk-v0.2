import {load} from 'cheerio';
import {randomBytes} from 'node:crypto';
import {catalogUrl, isProductUrl, matchWebsiteProducts, productUrlKey} from './preview-catalog';
import {requestPage, summarizeHtml, WebsiteHttpError, websiteRobots} from './website-extract';
import {validateWebsiteScanUrl} from './website-safety';
import {websiteLinkPriority, type WebsiteBusinessPage} from './website-business';
import {websiteGalleryPage} from './website-gallery';
import type {SyncProduct} from './business-sync-model';
import {WebsiteReadError,websiteReadFailure} from './website-errors';

export type SyncPageKind = 'home' | 'sitemap' | 'collection' | 'business' | 'product';
export type SyncPage = {url: string; kind: SyncPageKind; priority: number};
export type PendingSyncPage = SyncPage & {attempts: number};
export type SyncObservation = {product: SyncProduct; confidence: number};
export type SyncPageResult = {
  url: string;
  status: 'read' | 'ignored' | 'unavailable' | 'pending';
  links: SyncPage[];
  products: SyncObservation[];
  business_page?: WebsiteBusinessPage;
  limited?: boolean;
  error?: string;
};

const catalogPath = /\/(?:collections?|shop|store|catalog(?:ue)?|product-category|categor(?:y|ies)|products|items)(?:\/|$)/i;
const excludedPath = /\/(?:account|cart|checkout|login|logout|register|search|wp-admin|admin|api)(?:\/|$)/i;
const nonBusinessSitemap = /(?:^|[\/_-])(?:posts?|blogs?|authors?|tags?|news)(?:[._/-]|$)/i;
const limits = {linksPerPage: 1_200, sitemapEntries: 2_201};
// Portfolio builders can include substantial gallery state alongside the visible HTML.
const businessPageBytes = 900_000;
const priority = {home: 100, sitemap: 90, business: 84, collection: 80, product: 60};
const siteHost = (url: URL) => url.hostname.replace(/^www\./i, '');

export function syncWebsiteUrl(value: string) {
  const url = validateWebsiteScanUrl(value);
  if (url.pathname !== '/' || url.search) throw new Error('Enter your public website homepage without a page path or query.');
  return url.href;
}

export function syncStartPages(website: string): SyncPage[] {
  return [{url: website, kind: 'home', priority: priority.home}];
}

export function createSyncCrawler(website: string, signal: AbortSignal) {
  const root = new URL(website);
  const robots = websiteRobots(signal);
  function inScope(url: URL) {
    return siteHost(url) === siteHost(root) && (root.protocol !== 'https:' || url.protocol === 'https:') &&
      !excludedPath.test(url.pathname);
  }
  async function check(url: URL) {
    if (!inScope(url)) throw new WebsiteReadError('OUTSIDE_SOURCE','A page redirected outside the approved business website.');
    await robots.permitted(url);
  }
  function discover(raw: string, from: URL, kind?: SyncPageKind, linkScore=0): SyncPage | null {
    try {
      const url = validateWebsiteScanUrl(new URL(raw, from).href);
      if (!inScope(url) || /\.(?:pdf|docx?|jpe?g|png|webp|gif|svg|zip)$/i.test(url.pathname)) return null;
      if (kind === 'sitemap') {
        if (nonBusinessSitemap.test(url.pathname)) return null;
        return {url: url.href, kind, priority: priority.sitemap};
      }
      const product = catalogUrl(url.href, url);
      if (product && isProductUrl(product)) {
        for (const key of ['variant', 'size', 'color']) product.searchParams.delete(key);
        return {url: product.href, kind: 'product', priority: priority.product};
      }
      const pagination = new URLSearchParams();
      for (const key of ['page', 'paged']) {
        const value = url.searchParams.get(key);
        if (value && /^[1-9]\d{0,3}$/.test(value)) pagination.set(key, value);
      }
      url.search = pagination.toString();
      if (catalogPath.test(url.pathname) || (url.pathname === '/' && pagination.size)) {
        return {url: url.href, kind: 'collection', priority: priority.collection};
      }
      const businessScore = Math.max(linkScore,websiteLinkPriority('',url.pathname).score);
      const businessPage = kind === 'business' || businessScore >= 6 || websiteGalleryPage('', url.pathname);
      if (url.pathname !== '/' && businessPage) {
        url.search = '';
        // Prioritize services, hours and contact evidence in the seven text pages.
        return {url: url.href, kind: 'business', priority: priority.business+Math.min(5,Math.max(0,businessScore-6))};
      }
      return null;
    } catch {
      return null;
    }
  }
  function foundLinks(links: (SyncPage | null)[]) {
    return [...new Map(links.flatMap(link => link ? [[link.url, link] as const] : [])).values()];
  }
  async function read(page: PendingSyncPage): Promise<SyncPageResult> {
    const empty = {url: page.url, links: [], products: []};
    let stage:'robots'|'fetch'|'parse'|'discovery'='robots';
    try {
      const url = validateWebsiteScanUrl(page.url);
      await check(url);
      stage='fetch';
      const response = await requestPage(url, 0, page.kind === 'sitemap' ? 'sitemap' : 'html', signal, check,
        page.kind === 'business' ? businessPageBytes : undefined);
      stage='parse';
      if (page.kind === 'sitemap') {
        const $ = load(response.html, {xml: true});
        const index = $('sitemapindex').length > 0;
        if (!index && !$('urlset').length) {
          if (url.pathname==='/sitemap.xml'&&!url.search) return {...empty,status:'ignored'};
          throw new WebsiteReadError('SITEMAP_INVALID','The sitemap was not valid XML.');
        }
        const locations = $(index ? 'sitemapindex > sitemap > loc' : 'urlset > url > loc');
        const links = locations.slice(0, limits.sitemapEntries).map((_i, item) => $(item).text().trim()).get();
        return {...empty, status: 'read',
          links: foundLinks(links.filter(Boolean).map(location => discover(location, response.url, index ? 'sitemap' : undefined))),
          limited: locations.length > limits.sitemapEntries};
      }
      const summary = summarizeHtml(response, true, true, true);
      const products = matchWebsiteProducts([], summary.productLinks, response.url.href, summary.text, summary.products, 600)
        .flatMap(product => {
          if (!product.url) return [];
          const ownPage = productUrlKey(product.url, response.url) === productUrlKey(response.url.href, response.url);
          if (page.kind === 'product' && !ownPage) return [];
          const fromDetail = product.details && ownPage;
          const withOffer = product.variants?.length;
          return [{product, confidence: fromDetail ? 3 : withOffer ? 2 : 1}];
        });
      // Product pages provide item evidence. Following their related-product navigation
      // can multiply the crawl without improving discovery from sitemaps and collections.
      const listing = page.kind !== 'product';
      stage='discovery';
      const links = listing ? foundLinks([
        ...summary.productLinks.map(link => {
          const found = discover(link.url, response.url);
          return found?.kind === 'product' ? found : null;
        }),
        ...summary.navigation.filter(href => href && !href.startsWith('#')).map(href => {
          const found = discover(href, response.url);
          return found?.kind === 'collection' || found?.kind === 'product' ? found : null;
        }),
        ...summary.links.filter(link => link.score >= 6).map(link => discover(link.href, response.url, 'business',link.score)),
        ...(page.kind === 'home' ? [
          discover('/sitemap.xml', response.url, 'sitemap'),
          ...(await robots.sitemaps(response.url)).map(sitemap => discover(sitemap, response.url, 'sitemap')),
        ] : []),
      ]) : [];
      const business_page = (page.kind === 'home' || page.kind === 'business') ? summary.businessPage : undefined;
      if (page.kind === 'product' && !products.some(({product}) =>
        productUrlKey(product.url, response.url) === productUrlKey(response.url.href, response.url))) {
        return {...empty, status: 'unavailable', error: 'A product page did not expose readable product details.'};
      }
      return {...empty, status: 'read', links, products, business_page,
        limited: listing && (summary.navigation.length >= limits.linksPerPage || summary.productLinks.length >= 600)};
    } catch (error) {
      if (signal.aborted) return {...empty, status: 'pending'};
      if (page.kind === 'sitemap' && error instanceof WebsiteHttpError && [404, 410].includes(error.status)) {
        return {...empty, status: 'ignored'};
      }
      const failure=websiteReadFailure(error),reference=randomBytes(8).toString('hex');
      console.error('[HaloDesk website scan] '+JSON.stringify({event:'halodesk.website.read_failure',reference,stage,
        code:failure.code,...('httpStatus' in failure?{httpStatus:failure.httpStatus}:{}),attempt:page.attempts+1}));
      return {...empty,status:failure.retryable&&!page.attempts?'pending':'unavailable',
        error:failure.message+' Reference: '+reference};
    }
  }
  return {read};
}
