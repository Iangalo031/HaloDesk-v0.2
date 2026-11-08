import type {ImportDraft} from './import-draft';
import {retainWebsiteKnowledge} from './website-knowledge';

export type WebsiteReviewSelection = {
  excluded_website_pages?: string[];
  excluded_gallery_photos?: string[];
  excluded_website_facts?: number[];
  excluded_products?: string[];
  excluded_product_details?: string[];
  excluded_product_photos?: string[];
};

/** Keep the stored snapshot. Review requests can omit entries but cannot replace their source data. */
export function reviewedWebsiteFields(source: ImportDraft, selection: Record<string, unknown> = {}) {
  const result: Pick<ImportDraft, 'products' | 'websiteFacts' | 'websiteKnowledge' | 'websiteCoverage'> = {};
  if (source.websiteCoverage) result.websiteCoverage = source.websiteCoverage;
  if (source.websiteKnowledge) {
    result.websiteKnowledge = retainWebsiteKnowledge(source.websiteKnowledge, selection.excluded_website_pages, selection.excluded_gallery_photos);
  }
  if (source.websiteFacts) {
    const excluded = new Set(Array.isArray(selection.excluded_website_facts) ? selection.excluded_website_facts : []);
    result.websiteFacts = source.websiteFacts.filter((_fact, index) => !excluded.has(index));
  }
  if (source.products) {
    const selected = Array.isArray(selection.product_names) ? new Set(selection.product_names) : null;
    const excluded = new Set(Array.isArray(selection.excluded_products) ? selection.excluded_products : []);
    const withoutDetails = new Set(Array.isArray(selection.excluded_product_details) ? selection.excluded_product_details : []);
    const withoutPhotos = new Set(Array.isArray(selection.excluded_product_photos) ? selection.excluded_product_photos : []);
    result.products = source.products.filter(product => (!selected || selected.has(product.name)) && !excluded.has(product.name))
      .map(product => {
        const approved = {...product};
        if (withoutDetails.has(product.name)) {
          delete approved.variants;
          delete approved.bestseller;
          delete approved.details;
        }
        if (withoutPhotos.has(product.name)) {
          delete approved.photo;
          delete approved.gallery;
          delete approved.gallerySummary;
          delete approved.colorPhotos;
          delete approved.catalogColors;
          if (approved.variants) approved.variants = approved.variants.map(variant => {
            const {photo: _photo, ...rest} = variant;
            return rest;
          });
        }
        return approved;
      });
  }
  return result;
}
