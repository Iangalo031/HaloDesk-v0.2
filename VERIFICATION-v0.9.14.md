# HaloDesk 0.9.14 verification

Checked on 9 November 2026 against the Library-backed v0.9.13 source package. This is a development release package, not confirmation of a production deployment.

## Automated results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm test` — Node/security checks | 40 passed |
| `npm test` — Vitest integration/component checks | 383 passed across 24 files |
| Total automated tests | **423 passed; 0 failed** |
| `npm run build` | Passed Next.js production compilation, TypeScript, page generation and route generation |
| Migration safety | v0.9.14 applied twice in disposable PGlite after v0.9.13; compatible with the full development schema |

The 14 added integration/component cases cover:

- Rejection of another product’s gallery reference or recorded gallery owner/source while keeping the useful product identity/link.
- Product/schema/selected-photo verification on server and client before mounting a gallery image.
- Stable selected-photo-first SQL ordering across metadata pages, missing-selection reporting, bounded results and explicit public cache variation.
- Legacy detail-page and explicitly bound listing gallery compatibility.
- Ignoring late responses after a viewer closes.
- Exact listed color selection from the grounded reply on a short follow-up, without rewriting the natural answer.
- Owner catalog publication boundaries, tenant isolation, invalid page requests, normalized product-name search, 20-record paging and SQL gallery projection.
- Lazy catalog loading, preserved Brain section, review-panel keyboard focus/background isolation, and configure-before-start for the website scan action.

Existing preview access, OAuth, channel, import consent, chat/media, sync worker, booking, learning and security tests also pass. External services in these suites use controlled fixtures; they are not live provider certifications.

## Browser checks

Used the actual owner/chat components and CSS in a temporary internal preview with deterministic API fixtures. Product metadata for Anna and dalia came from the two public product pages; their selected images loaded from those declared source URLs. No live owner record or real business publication was changed.

Observed:

- Desktop Business Brain overview, published counts/contact/source links, optional setup steps and source choices.
- Import draft review drawer, close/resume behavior, background isolation and disabled publishing before approval.
- Website sync review and publication through the fixture workflow.
- Live-chat rendering of dalia’s own Dirty White image from the `baruray/color-1` reference, with the correct product link and color caption; Anna’s `recovery-roller` image was not used for that view.
- A 390 × 844 mobile workspace: readable overview, product details, full-width Guide/review drawer, Saved answers and More navigation. The mobile document had no horizontal overflow (373px client and scroll width, excluding its scrollbar).
- Saved-answer draft remained disabled for publishing before approval; fixture publication closed the panel, returned focus to its trigger and showed the saved answer.
- New-business onboarding step labels, category/timezone guidance and the primary “Create workspace & add info” action.

This preview used Vite wrappers for Next.js routing and in-memory API fixtures. The fixture required a randomUUID shim because its internal HTTP hostname is not a secure context; production code continues to use the existing HTTPS/localhost behavior. This was not a live Next.js + Neon + OpenAI end-to-end session, and the fixture response text is not an AI quality benchmark.

## Source check and scope

Read two public HTML documents once each, approximately 20.6 KB per document. The current dalia product page declares its own `baruray` main and Dirty White image references. Anna declares separate `recovery-roller` references. No image bytes were downloaded by that extraction check. A bounded number of source images were then viewed during browser QA.

The reported production mismatch is real from the supplied transcript/screenshot. Its exact original trigger was not reproduced against the user’s deployed session or database. The new checks protect recorded ownership and response identity; they cannot detect every mislabeled or semantically incorrect merchant image.

The release preserves the baseline marketing/landing files, static public assets and OAuth route sources byte for byte. It changes the owner workspace UI, catalog/gallery integrity and relevant tests. No new dependency or model provider is introduced. No AI model/environment configuration was changed.

## Operational limits

- Apply `db/migrate-v0.9.14.sql` before deploying the source. Old installations need the README prerequisites first.
- Resync and publish to refresh old snapshots and explicitly bind gallery ownership. Fresh preview data and a new chat are needed for a clean regression check.
- Old image URLs can expire, be blocked, or return the wrong merchant asset. A mismatched/changed gallery is rejected with a link fallback. Versioned image URLs remain preferable.
- Existing 24-photo/product and sync caps remain. A successful scan is not proof of complete catalog or image coverage.
- No production migration, deployment, live model evaluation, paid load test or actual Neon billing measurement was performed.
- The separate JoFitness media/database transfer path is outside this HaloDesk source package.

Follow [UPGRADE-v0.9.14.md](UPGRADE-v0.9.14.md) for installation and the post-deployment test sequence.
