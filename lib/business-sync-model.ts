import type {PreviewProduct} from './preview-catalog';
import type {GalleryCard} from './product-media';
import type {ImportDraft} from './import-draft';

export const syncFrequencies = {
  manual: 'Manual',
  daily: 'Daily',
  every_other_day: 'Every other day',
  weekly: 'Weekly',
  monthly: 'Monthly',
} as const;
export type SyncFrequency = keyof typeof syncFrequencies;
export const syncCatalogLimit = 2_000;
export const syncPageLimit = 2_200;
export const syncCsvLimitBytes = 2_000_000;
export const syncReviewPageSize = 20;
export const syncCsvHeaders = 'name,product_url,description,category,sku,size,color,price,currency,stock,image_url,gallery_image_urls';

export type SyncProduct = PreviewProduct;
export type SyncMediaReport = {with_photos:number;without_photos:number;photos:number;capped:number;metadata_bytes:number};
export type WebsiteBookingDrafts = {
  status: 'ready' | 'unavailable';
  suggestions: ImportDraft['services'];
};

export type SyncState = {
  settings: {website_url: string; frequency: SyncFrequency; next_run_at: string | null; approved: boolean} | null;
  run: {
    id: string;
    source: 'website' | 'csv';
    status: 'queued' | 'running' | 'review' | 'published' | 'failed' | 'discarded';
    discovered: number;
    checked: number;
    unavailable: number;
    limited: boolean;
    product_count: number;
    error: string | null;
    color_requests?: number;
    color_fetches?: number;
    color_cache_hits?: number;
    colors_checked?: number;
    color_image_bytes?: number;
    media?: SyncMediaReport | null;
  } | null;
  published: {website_at: string | null; catalog_at: string | null; product_count: number; limited: boolean;media?: SyncMediaReport | null;
    galleries: GalleryCard[]; booking: WebsiteBookingDrafts | null};
  review: {products: SyncProduct[]; pages: {url: string; title: string; excerpt: string}[];
    galleries: GalleryCard[]; booking: WebsiteBookingDrafts | null} | null;
  local_worker: boolean;
};
