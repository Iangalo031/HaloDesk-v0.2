# HaloDesk 0.9.16 verification

Prepared 9 November 2026 from the authoritative 0.9.15 package, with the accepted 0.9.14 story and surrounding landing copy restored. No live deployment, real-model request, provider sign-in or production database mutation was performed.

## Automated checks

| Check | Result |
| --- | --- |
| Node/security tests | 40 passed |
| Vitest integration/component tests | 390 passed across 25 files |
| Total | **430 passed, 0 failed** |
| TypeScript | Passed |
| Production build | Passed compilation, TypeScript, page generation and route generation |
| Portable preview export | Built successfully with embedded CSS, JS, initial markup and original brain image |

The seven showcase tests cover the original artwork URL, three capability panels, local sample cadence, review-before-adoption sequence, verified correction sequence, keyboard selection, finite one-time playback, offscreen/hidden cancellation, cleanup and reduced motion. They also verify no fetch request is made by sample controls, that the retired chooser is absent, and that the portable CTA uses the real HaloDesk entry point.

The retained hero HTML fixture and stylesheet digest match the approved 0.9.14 boundary. A new accepted-story fixture confirms the original story is restored exactly. Server rendering includes one Business Brain section and one website input, and leaves preview overlays closed. Existing marketing initialization, early-submit and calibrated hero-motion tests pass.

A byte comparison found no changes in 154 protected files under the API, library, database, owner-component and original marketing-asset/animation paths relative to 0.9.14. The complete file comparison against the delivered 0.9.15 archive limits code changes to landing components, the retired review route, package version metadata and tests. Backend behavior is retained.

## Cloud browser observations

The temporary local preview uses the actual React components and styles, original static assets and existing marketing scripts. Its preview API responses are local sample errors; no real website was scanned during visual QA.

Verified:

- Original hero appearance, then navigation to the new Business Brain section.
- The original neural-brain artwork loaded and isolated from the hero graphic, with connected light paths and three floating sample panels.
- Sample sync cadence selection, staff-answer playback, feature-tab selection and visible adopted-answer state.
- Desktop landing and standalone preview, a 1024px tablet frame, a 390px mobile preview and a 320px mobile landing frame.
- No horizontal document overflow in the inspected views. The mobile 390px, mobile 320px and tablet 1024px frames measured equal client/scroll widths of 373px, 303px and 1007px respectively, after scrollbar space.
- Mobile navigation opens, follows Business Brain and closes; the smallest-screen feature tabs reveal the selected panel.
- The exact downloadable `HaloDesk-v0.9.16-Business-Brain-Preview.html` opens, displays its embedded original artwork, switches features, accepts a sample weekly schedule and plays the staff-answer example. It has no external script or stylesheet dependency.

The portable preview console contained browser-extension metadata errors, with no application error observed. Full-page screenshot capture timed out; normal viewport captures and DOM/state checks succeeded.

## Limits

This is a design correction, not an AI-model or reliability upgrade. The examples illustrate existing capabilities with sample data. Continuous improvement still depends on reviewed source updates and eligible staff answers; no new automatic chat-history import or autonomous knowledge-gap detector is implied.

No new environment variable, migration or dependency is introduced. Production OAuth, live sync scheduling and real customer conversations were not exercised in this design-only QA session.
