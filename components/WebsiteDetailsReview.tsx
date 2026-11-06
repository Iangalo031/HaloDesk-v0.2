'use client';

import WebsiteKnowledgeReview from './WebsiteKnowledgeReview';
import type {ImportDraft} from '@/lib/import-draft';
import {websiteFactLabels} from '@/lib/website-business';
import type {WebsiteReviewSelection} from '@/lib/website-review';
import type {WebsiteCoverage} from '@/lib/website-extract';
import {normalizeProductPhoto} from '@/lib/product-media';

const pageStatus = {
  read: 'Read',
  unavailable: 'Could not read',
  blocked: 'Site limits automated reading',
};

export function WebsiteCoverageReview({coverage}: {coverage: WebsiteCoverage}) {
  const read = coverage.pages.filter(page => page.status === 'read').length;
  const productPages = coverage.pages.filter(page => page.kind === 'product' && page.status === 'read').length;
  return <fieldset className="knowledge-editor">
    <legend>Website scan coverage</legend>
    <p>Scanned <time dateTime={coverage.checkedAt}>{new Date(coverage.checkedAt).toLocaleString()}</time>.</p>
    <p>{read} of {coverage.pages.length} requested pages read · {productPages} product pages</p>
    {coverage.unreadProductLinks > 0 && <p>{coverage.unreadProductLinks} linked product pages were outside this scan.</p>}
    <details>
      <summary>See pages and scan results</summary>
      <ul>{coverage.pages.map((page,index) => <li key={index}>
        {pageStatus[page.status]} · <a href={page.url} target="_blank" rel="noopener noreferrer">{page.url}</a>
      </li>)}</ul>
    </details>
  </fieldset>;
}

function toggle<T>(current: T[] | undefined, value: T, keep: boolean) {
  const values = current ?? [];
  return keep ? values.filter(item => item !== value) : [...values, value];
}

export default function WebsiteDetailsReview({draft,selection,disabled,onChange}: {
  draft: ImportDraft;
  selection: WebsiteReviewSelection;
  disabled: boolean;
  onChange: (selection: WebsiteReviewSelection) => void;
}) {
  return <>
    {draft.websiteCoverage && <WebsiteCoverageReview coverage={draft.websiteCoverage}/>}
    <WebsiteKnowledgeReview
      pages={draft.websiteKnowledge ?? []}
      excluded={selection.excluded_website_pages ?? []}
      disabled={disabled}
      onChange={pages => onChange({...selection,excluded_website_pages:pages})}
    />
    {!!draft.websiteFacts?.length && <fieldset className="knowledge-editor" disabled={disabled}>
      <legend>Review public business details</legend>
      {draft.websiteFacts.map((fact,index) => <div className="knowledge-item" key={index}>
        <label><input type="checkbox" checked={!selection.excluded_website_facts?.includes(index)}
          onChange={event => onChange({...selection,excluded_website_facts:toggle(selection.excluded_website_facts,index,event.target.checked)})}/>
          {websiteFactLabels[fact.kind]} · {fact.value}
        </label>
        {fact.quote !== fact.value && <p>{fact.quote}</p>}
        <a href={fact.url} target="_blank" rel="noopener noreferrer">Source ↗</a>
      </div>)}
    </fieldset>}
    {!!draft.products?.length && <fieldset className="knowledge-editor" disabled={disabled}>
      <legend>Review products</legend>
      <p>Listed sizes and colors describe choices. Check the offer for a specific combination before quoting stock or price.</p>
      {draft.products.map(product => {
        const details = product.details;
        const photo = normalizeProductPhoto(product.photo);
        const kept = !selection.excluded_products?.includes(product.name);
        const sizes = details?.sizes.length ? details.sizes
          : [...new Set((product.variants ?? []).flatMap(variant => variant.size ? [variant.size] : []))];
        return <div className="knowledge-item" key={product.name}>
          <label><input type="checkbox" checked={kept}
            onChange={event => onChange({...selection,excluded_products:toggle(selection.excluded_products,product.name,event.target.checked)})}/>
            <strong>{product.name}</strong>{product.category && <span> · {product.category}</span>}
          </label>
          {product.description && <p>{product.description}</p>}
          {product.url
            ? <p><a href={product.url} target="_blank" rel="noopener noreferrer">Open product page ↗</a></p>
            : <p>Product link could not be matched confidently.</p>}
          {photo && <div>
            <img className="hd-review-product-photo" src={photo.thumbnailUrl ?? photo.url}
              alt={`Catalog photo of ${product.name}`} loading="lazy" decoding="async" referrerPolicy="no-referrer"
              onError={event => { event.currentTarget.hidden = true; }}/>
            <label><input type="checkbox" checked={kept && !selection.excluded_product_photos?.includes(product.name)} disabled={!kept}
              onChange={event => onChange({...selection,excluded_product_photos:toggle(selection.excluded_product_photos,product.name,event.target.checked)})}/>
              Use this product photo in chat
            </label>
            {product.photo?.source && <a href={product.photo.source.url} target="_blank" rel="noopener noreferrer">Photo source ↗</a>}
          </div>}
          {sizes.length ? <p>Listed sizes · {sizes.join(', ')}</p> : details && <p>No size choices captured.</p>}
          {details?.colors.length ? <p>Listed colors · {details.colors.join(', ')}</p> : null}
          {!product.variants?.some(variant => variant.price) && <p>No price captured for this product.</p>}
          {(details || !!product.variants?.length || product.bestseller) && <details>
            <summary>Website snapshot</summary>
            {details && <p>Source · <a href={details.source.url} target="_blank" rel="noopener noreferrer">Product page ↗</a></p>}
            {details?.sizeChart && (details.sizeChart.measurements
              ? <p style={{whiteSpace:'pre-wrap'}}>{details.sizeChart.measurements}</p>
              : <p>The page has a size chart control. Measurements were unavailable in the scan.</p>)}
            {product.bestseller && <p>Bestseller badge · <a href={product.bestseller.url} target="_blank" rel="noopener noreferrer">Source ↗</a></p>}
            {!!product.variants?.length && <>
              <p>Prices and stock reflect the website at scan time.</p>
              <ul>{product.variants.map((variant,index) => <li key={index}>
                {[variant.size,variant.color,(!variant.size&&!variant.color)&&'Product listing',
                  variant.price&&`${variant.price.currency} ${variant.price.amount}`,variant.stock?.replaceAll('_',' ')||'stock unconfirmed']
                  .filter(Boolean).join(' · ')} · <a href={variant.source.url} target="_blank" rel="noopener noreferrer">Source ↗</a>
              </li>)}</ul>
            </>}
            <label><input type="checkbox" checked={kept && !selection.excluded_product_details?.includes(product.name)} disabled={!kept}
              onChange={event => onChange({...selection,excluded_product_details:toggle(selection.excluded_product_details,product.name,event.target.checked)})}/>
              Use these snapshot details in chat
            </label>
          </details>}
        </div>;
      })}
    </fieldset>}
  </>;
}
