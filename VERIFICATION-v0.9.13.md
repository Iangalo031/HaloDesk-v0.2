# Verification — HaloDesk 0.9.13

Validated against the authoritative v0.9.12 source archive; the JoFitness 0.4.0 transfer-fix source was inspected read-only.

## Automated checks

- `npm test`: **409 passed** — 40 Node security checks and 369 integration tests in 24 files.
- `npm run build`: production compilation, TypeScript, static generation and route collection passed with Next.js 16.4.3. The production routes include both scoped photo metadata endpoints.
- The new migration runs against isolated Postgres/PGlite, including reapplication. No live Neon database is used by the automated tests.

Meaningful gallery/transfer checks cover:

- JSON-LD multi-angle photos and exact variant color/SKU associations; bounded product media regions and inactive carousel slides; exclusion of recommendations and non-product graphics.
- Public serialized product props parsed without script execution, cross-product rejection, URL validation, exact-reference/thumbnail-pair deduplication and preservation of color/version query parameters.
- CSV galleries, overlapping color names, bounded unique-photo counts and owner exclusion of all associated product media.
- SQL projection before the database response, four-reference pagination, published-business scoping, rejected/unreviewed preview data and preview owner identity.
- A real worker → review → publish → chat → photo-metadata flow with no source image download for a text-resolved catalog.
- Both landing DOM and React chat gallery behavior: no metadata request before opening, only the active gallery image mounted, metadata paging on demand and reuse of already read pages.
- Small saved chat attachments; no full gallery in history or AI product evidence.
- Reuse of unchanged color checks, expiry and URL/context invalidation, separate tenant caches, run/day/product caps and the source-image payload threshold.
- Idle transcript polling returns only a revision and skips SQL message-body queries. New messages, human takeover and channel delivery-status changes still refresh the thread. Inbox previews are shortened in SQL.

The fixture with 24 long image references returns a compact product record less than one-fifteenth the size of the full JSON record. This is a controlled result, not a measured percentage reduction in a production bill.

## Public JoCollection page check

A single public request to `https://jocollection.com/products/girlie` returned HTTP 200 and **20,795 bytes of HTML**. Parsing that response captured **three distinct photo URL references** and the listed colors **Champagne Beige** and **light yellow**. The supported public product-prop reader found color-image references missing from the single JSON-LD image. The sample gallery did not hit a parsing/photo cap.

**Zero image files were downloaded for this page check.** It validates metadata extraction; it does not establish image availability, visual color, current stock, complete store coverage or production billing impact. No exhaustive live catalog crawl, live customer messaging or live-model conversation benchmark was performed for this release.

## Boundaries

- Photos remain on their original website/CDN. Browser photo views can still consume that source's bandwidth, and can cause source Neon reads for legacy database-backed image routes on cache misses.
- Reports measure captured references and the successful image payloads processed by optional color checks, not total HTTP traffic or Neon invoice metrics.
- AI model settings, HaloDesk branding, the approved landing design and existing authentication credentials are preserved.
- No production deployment, database migration, paid service setup or JoFitness media migration was executed here. Apply the migration, deploy, then resync/publish as described in `UPGRADE-v0.9.13.md`.
