# HaloDesk 0.9.13 — product galleries with bounded transfer

## Install on the existing HaloDesk project

1. Keep your own `.env.local`, Netlify variables and database. This package does not contain your credentials. Do not rerun `schema.sql` on an existing database.
2. In Neon SQL Editor, select the same project/branch used by HaloDesk's `DATABASE_URL`. Run **`db/migrate-v0.9.13.sql`** before deploying. It adds JSON projection/report functions and two small sync-run fields. A v0.9.12 installation already has the required migrations through v0.9.11; older installations must apply their missing prerequisites in README order first. The new migration is safe to rerun.
3. Replace the project source with this package, then run:

   ```powershell
   npm.cmd ci
   npm.cmd test
   npm.cmd run build
   ```

4. Deploy to your existing Netlify site. **No new environment variable, paid media service, or AI model is required.** Keep your existing hostname, callback settings, sync frequency and secret values.
5. In Business Brain → Sync Business Data, run **Sync now**, inspect the photo report, and publish the reviewed run when requested. Existing records acquire galleries only after a new scan. For the landing preview, start a new website preview and approve the captured data.

No production database migration, Netlify deployment or external media migration was performed while preparing this package.

## What changed

- Capture multiple product photos from Product/ProductGroup JSON-LD, identifiable product media regions (including inactive carousel slides), and supported public Next.js product props. Serialized data is parsed as JSON; scripts are never executed and hidden/authenticated APIs are never guessed or called.
- Preserve explicit color/SKU associations. Keep distinct color/version URLs. Deduplicate exact references and declared thumbnail/original pairs. Similar filenames or similar-looking colors do not establish identity.
- Up to **24 unique photo references per product**, shared across its variants; existing sync caps remain **2,000 products / 2,200 URLs**. A capped gallery is reported as partial. These are captured photo links, not a claim that every website image was found or decoded successfully.
- Optional CSV column **`gallery_image_urls`** accepts HTTPS links separated by `|`. Those photos inherit the row's explicit color/SKU. Existing `image_url` is still supported; existing CSV size/row/variant checks remain in force.
- Chat still answers naturally from reviewed product evidence. The exact product name stays linked to its product page. A selected product with several captured photos has **View N captured photos** in both the landing preview and live web chat.
- Initially show at most three product cards, using source-provided thumbnails where available. Extra product cards are mounted only on request. Opening a gallery fetches up to four metadata references; only its current image is mounted. Browsing does not make another AI request or rescan the source website.
- A failed photo retains the product link and displays a useful message. A public page with only unsupported JavaScript data, blocked media, expired URLs or hotlink protection can still have missing photos. Publishing a partial run never proves the complete catalog was captured.

## How this controls Neon and source-site transfer

**Neon stores URLs and small metadata for these galleries, never downloaded image bytes or Base64.** SQL removes full galleries before returning chat search results, preview-chat drafts, color-processing inputs and owner review pages. Chat history stores a small, validated gallery reference and count, not a copy of all photos. The full gallery is not sent to the AI.

Photo coverage totals are computed **once when a run finishes**, then reused in status polling. They include products with/without photos, captured reference count, capped galleries and saved gallery JSON metadata size. These are application counters, not your Neon invoice or total database size.

Live web chat and owner thread polling now send a small conversation revision. If messages, staff mode and channel delivery status are unchanged, the database returns no message bodies. New messages, takeover/release and delivery changes still refresh the transcript. Public chat polling pauses in a hidden tab. The owner inbox also selects only a 240-character text preview inside SQL, excluding attachment metadata before it leaves Neon.

Public gallery metadata is scoped to an active business's published catalog, four references per request, with browser/CDN caching (60 seconds / 5 minutes). Preview metadata requires the unexpired session, approval and matching owner, and is never publicly cached. Older catalogs remain subject to the existing sync retention/pruning policy.

Selective color estimation remains a separate bounded background phase:

- Text labels are tried first. Only a correctly paired unresolved-color image is eligible.
- Reuse an unchanged image URL/context/model for **seven days**, including unclear estimates. Preserve the original estimate date. A changed URL/context/model or expired check can trigger a bounded image download; identical downloaded bytes reuse the earlier AI result.
- Existing limits remain: 12 new analyses/run, 40/business/UTC day, two new analyses/product/run and 32 image checks/run. Stop starting additional checks after **10 MB of successfully processed source image payloads** in a run; the final in-flight image can add up to 2.5 MB. Failed requests, redirects, robots/HTML traffic and browser photo views are outside that payload counter. This is not a strict total-traffic billing meter.
- Photo estimates remain appearance estimates, never merchant-confirmed color, size, price or stock. If a source silently changes bytes behind the same URL, its cached appearance estimate can be up to seven days old. Versioned media URLs allow a changed image to be noticed sooner. `HALODESK_COLOR_VISION_ENABLED=false` remains available to disable this optional phase.

### Important for your JoCollection site

Saving only URLs in **HaloDesk's** Neon database does not eliminate transfer from the **source site's** database. When a customer's browser requests a JoCollection `/api/storefront-media/...` URL, a cache miss can still read its legacy image bytes from JoCollection's Neon database. External/CDN-hosted media and the JoFitness 0.4.0 query/cache fixes address that separate path. This update does not alter the JoFitness project or run its Cloudinary migration.

Source websites still serve the HTML used by a scan. Choose an appropriate sync schedule; do not run frequent complete scans just to test the chat. Browsing an already published gallery reads the stored metadata and does not initiate a fresh crawl.

## Check after deployment

1. Resync a multi-photo product; compare captured URLs/color labels to its page. Check missing/capped counts before publication.
2. Ask for that product and photos, then browse Next/Previous. Only the viewed photo should load; opening more products is explicit.
3. Ask a follow-up about a different color. Keep photo appearance, listed color and verified variant stock distinct.
4. In browser Network, gallery routes should return JSON metadata, not image binaries. Original images load directly from their source/CDN. No gallery-request loop should run while idle.
5. Inspect actual Neon transfer growth against real traffic after deploying both projects' relevant fixes. Controlled payload tests cannot establish a percentage reduction in a live bill.

Technical references: [Neon network transfer](https://neon.com/docs/introduction/network-transfer), [browser lazy loading](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Lazy_loading).
