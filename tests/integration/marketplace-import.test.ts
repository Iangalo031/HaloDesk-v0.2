import {describe, expect, it, vi} from 'vitest';
import {EventEmitter} from 'node:events';

const network = vi.hoisted(() => ({requested: [] as string[]}));
vi.mock('node:dns/promises', () => ({lookup: async () => [{family: 4, address: '8.8.8.8'}]}));
vi.mock('node:https', () => ({default: {
  request: (url: URL, _options: unknown, handle: (response: EventEmitter) => void) => {
    network.requested.push(url.href);
    const request = new EventEmitter() as EventEmitter & {end: () => void};
    request.end = () => queueMicrotask(() => {
      const response = Object.assign(new EventEmitter(), {
        statusCode: 302, headers: {location: 'https://shopee.ph/another-shop'},
      });
      handle(response);
      response.emit('end');
      request.emit('close');
    });
    return request;
  },
}}));

import {POST as preview} from '@/app/api/preview/route';
import {extractWebsite, requestPage} from '@/lib/website-extract';
import {createSyncCrawler, syncWebsiteUrl} from '@/lib/business-sync-crawl';
import {readSyncCsv} from '@/lib/business-sync-csv';

describe('marketplace catalog boundaries', () => {
  it.each(['https://www.lazada.com.ph/', 'https://shopee.ph/example-store', 'https://s.lazada.com.ph/s/example'])(
    'rejects %s before looking up or analyzing a site',
    async url => {
      const result = await preview(new Request('https://halodesk.test/api/preview', {
        method: 'POST', headers: {origin: 'https://halodesk.test', 'Content-Type': 'application/json'},
        body: JSON.stringify({url, consent: true}),
      }));
      expect(await result.json()).toMatchObject({code: 'MARKETPLACE_CATALOG_REQUIRED', error: expect.stringContaining('seller shop')});
      await expect(extractWebsite(url)).rejects.toMatchObject({code: 'MARKETPLACE_CATALOG_REQUIRED'});
      expect(() => syncWebsiteUrl(url)).toThrow(/seller shop/);
      expect(network.requested).toEqual([]);
    },
  );

  it('blocks redirects and saved sync jobs from reaching another marketplace shop', async () => {
    await expect(requestPage(new URL('https://example-shop.com/'))).rejects.toMatchObject({code: 'MARKETPLACE_CATALOG_REQUIRED'});
    expect(network.requested).toEqual(['https://example-shop.com/']);
    const previous = createSyncCrawler('https://shopee.ph/', AbortSignal.timeout(2000));
    expect(await previous.read({url: 'https://shopee.ph/', kind: 'home', priority: 100, attempts: 0}))
      .toMatchObject({status: 'unavailable', links: [], products: []});
    expect(network.requested).toEqual(['https://example-shop.com/']);
  });

  it('keeps marketplace listing links in an explicitly uploaded seller catalog', async () => {
    const csv = new File([
      'name,product_url,sku,price,currency\n',
      'Jo leggings,https://shopee.ph/product/111/222,JO-001,990,PHP\n',
    ], 'my-seller-catalog.csv', {type: 'text/csv'});
    expect(await readSyncCsv(csv)).toMatchObject([{
      name: 'Jo leggings', url: 'https://shopee.ph/product/111/222',
      variants: [{sku: 'JO-001', price: {amount: 990, currency: 'PHP'}}],
    }]);
    expect(syncWebsiteUrl('https://jocollection.com/')).toBe('https://jocollection.com/');
  });
});
