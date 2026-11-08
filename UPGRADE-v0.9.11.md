# HaloDesk v0.9.11 — Selective color analysis and catalog counts

## Result

HaloDesk keeps each shop's original color names and adds searchable color groups. A website sync uses text first, then analyzes a suitable product/variant photo only when a color label remains ambiguous. Customers use the saved catalog information; a chat message does not start an image-analysis request.

The update also supplies a server-counted catalog total as answer evidence. Previously, a correct calculated count could be removed because its number was absent from the individual product snippets, leaving “Some figures still need confirmation.” Counts now carry their own evidence and describe captured product records, rather than stock units or the entire store's inventory. Unsupported prices and other unsupported numerical claims remain blocked; independently supported answer parts are retained.

## Install and deploy

1. Copy the contents of `HaloDesk-v0.9.11` into the existing project directory containing `package.json`. Keep your own `.env.local` and production credentials.
2. In the same Neon project/branch used by this deployment, run the complete **`db/migrate-v0.9.11.sql`** in the SQL Editor **before deploying the code**. The existing migrations through v0.9.5 remain prerequisites. The new migration adds a color-search index, derived-result cache, and durable usage counters; it does not delete business data or conversations. It can be rerun safely.
3. Deploy to the existing Netlify site with `npm run build`. The lockfile includes `sharp` explicitly for bounded in-memory image resizing.
4. Keep the existing website-sync setup (`HALODESK_BUSINESS_SYNC_ENABLED=true`, production `HALODESK_BASE_URL`, protected `REMINDER_CRON_SECRET`, and `OPENAI_API_KEY`). The photo model uses the existing `OPENAI_IMPORT_VISION_MODEL`, defaulting to `gpt-4.1-mini`. No change to the customer-chat model is required.
5. Open the workspace's **Business Brain → Sync Business Data → Sync now**. A new website sync populates color groups and the searchable color index. Old imported/published data is not automatically rewritten by the migration.
6. Review the captured products and **Review color matching** details, then publish if the run is awaiting review. Previously approved websites retain the existing automatic publication behavior for complete later runs. Photo-derived groups remain marked as estimates even after publication.

To disable paid photo estimation, set **`HALODESK_COLOR_VISION_ENABLED=false`** and redeploy. It defaults to enabled when omitted. Text-based matching still works. Changing this setting does not erase previously published estimates; a new sync replaces them with the newly captured color information.

## Text first, selective vision second

- Clear color names such as Blush Pink or light yellow are grouped from text, with their original labels retained. Known aliases such as Midnight Onyx are grouped for search. Ambiguous words such as Midnight, Pearl, or Moon Mist stay unresolved until usable supporting information is available.
- Beige and off-white/cream/ivory remain separate from pure white. Multicolored items retain their multiple color groups; grouping does not create a new selectable variant.
- The selected photo must be paired to the same color label through product/variant data or a named gallery image. A general main photo is used only when there is one named color. A product's first paired image can be used when the same variant has several viewing angles.
- Public HTTPS raster photos are fetched with checked/pinned DNS and redirect validation, robots handling, time/byte limits, MIME/magic validation, and a 24-megapixel decode limit. Images are resized to fit 768 × 768 before being sent inline to the AI. Downloaded/processed image binaries are not saved.
- The AI estimates only the target product's visible colors. Unknown or failed results stay unconfirmed. Photo color never establishes stock, available size/color combinations, price, or an exact shade. Customer replies are instructed to distinguish visual estimates from the merchant's own labels.
- Color-specific product cards use a paired photo when captured, rather than showing an unrelated main-photo color as the requested variant.

## Cost and processing limits

| Scope | Limit |
| --- | --- |
| New vision-request attempts per website sync | 12 |
| New vision-request attempts per business per UTC day | 40 |
| New vision-request attempts per product in one sync | 2 |
| Public image downloads per website sync | 32 |
| Maximum downloaded image size | 2.5 MB |

Attempts are reserved before API work and can include failed requests. Daily counters are separate from sync-run history, so deleting or pruning old runs does not reset the allowance. These limits bound work; they are not a promise of a particular dollar cost. Actual billing depends on the configured model and usage.

Results are cached per business and product/label/model context. Image bytes are checked before reusing an estimate: unchanged content reuses the result even if its CDN URL changed; changed content or product context requires a new estimate. Unclear results are cached too, so the same ambiguous photo is not repeatedly billed. Transient failures use a one-hour retry delay. Cached results are never shared as universal meanings across shops.

When limits are reached, the sync completes with the remaining colors unconfirmed. Later syncs can fill those gaps while reusing earlier estimates. The worker resumes unfinished work across invocations. The owner panel shows processed products, new photo analyses, and reused results.

Unused cache rows are eligible for cleanup after 90 days and old daily counters after 60 days through the existing protected maintenance task. No transcript retention behavior changes.

## Preview and CSV behavior

The public website preview and ordinary imported catalogs receive text-based color groups and captured-record count evidence. Paid photo estimation runs in the background **website-sync workflow**, not during public preview scans or customer chat. CSV catalogs use their supplied color labels and preserve image/variant associations; this release does not start photo-analysis work for a CSV upload.

## Verify after deployment

1. Run a new website sync and check its color details. On the previously inspected Jo Fitness pages, Eloisa lists Midnight Onyx/Blush Pink and Girlie lists Champagne Beige/light yellow; those labels can be resolved from text without vision requests. These were source-extraction checks, not a claim about current stock.
2. Ask “Ilang products ang nasa catalog? May white ba?” The count should describe the captured catalog, including partial-scan scope when relevant. A color answer must distinguish a listed color from an image-based estimate and must not turn beige/cream into pure white.
3. For an ambiguous label with a paired photo, compare the saved estimate with the actual product photo in **Review color matching**. If no suitable photo was captured, the color stays unconfirmed.
4. Sync again. Already analyzed items with unchanged image content should reuse their results. Previously unprocessed items may consume new requests within the limits.
5. Ask about a specific size and color. The bot should use actual variant evidence where available, rather than infer stock from a photo or from separate size/color lists.

The privacy notice now describes selected public-product-photo processing and derived-result caching. The approved landing layout, OAuth validation, and customer-chat model are preserved.

## Validation

Passed: **40 security tests and 326 integration/UI tests (366 total)**, TypeScript, and the Next.js production build from a clean generated cache. The lockfile passed an offline `npm ci --dry-run` consistency check.

Tests cover text-only skips, unknown-color selection, real raster preparation with controlled HTTP responses, end-to-end worker/review/retrieval, hash/context invalidation, cache isolation between businesses, unclear/failed responses, resumability, per-product/run/day caps, and persistence of the daily allowance after run pruning. They also verify white versus beige/off-white, catalog search beyond a shortlist, and grounded count answers that retain independent supported details.

The migration was applied twice to an ephemeral database while preserving an existing business record. The production server returned HTTP 200 for `/`, `/privacy`, and `/data-deletion`; the privacy update is public without login. A source comparison verified that the approved landing component, OAuth modules, and customer-chat model selection are unchanged.

Automated vision-provider responses are controlled test fixtures, not a benchmark of real model color accuracy. The Jo Fitness checks used captured first-party page HTML. No live OpenAI color request, production database migration, or Netlify deployment was performed here; verify the deployed workflow with representative shop photos.

API reference: [OpenAI images and vision](https://developers.openai.com/api/docs/guides/images-vision).
