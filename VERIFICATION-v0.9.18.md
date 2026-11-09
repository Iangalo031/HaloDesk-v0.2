# HaloDesk 0.9.18 verification

Prepared 9 November 2026 from the saved 0.9.17 project. This is a landing visual update. No production deployment, database mutation, live chatbot-model request or provider sign-in was performed.

## Automated checks

| Check | Result |
| --- | --- |
| Node/security tests | 40 passed |
| Vitest integration/component tests | 395 passed across 25 files |
| Total | **435 passed, 0 failed** |
| Production build | Passed compilation, TypeScript, page generation and route generation |
| Standalone export | Built, syntax checked and opened in the cloud browser |

The twelve showcase tests cover the existing finite sequence, one-panel boundary, handoffs, review order, keyboard selection, local schedule, pause/resume behavior, hidden/offscreen cleanup and reduced motion. They also verify:

- A high-definition, lazy-loaded brain asset replaces the former crop in this section.
- Automatic playback remains on the introduction until the image is ready.
- Sync uses the source-flow illustration, staff answers use a conversation, and improvement uses a knowledge-cycle illustration. The unrelated visual is absent in each selected scene.
- A missing connection is described as filled only after the correction and review beats.
- The accepted hero HTML, original story and hero stylesheet digest still match their retained fixtures. Initial rendering contains one website input, one Business Brain section and no detail panel.

An earlier full run passed 434 tests; the final full run passed 435 after the media-ready playback check was added. The final production build includes the finished diagrams, transparent knowledge-core facets, mobile headline scaling, overflow clipping and media-readiness logic.

## Preservation and assets

A complete comparison against the saved 0.9.17 ZIP limits modified source to the showcase, its stylesheet, focused preview wrapper, tests, release notes and package version metadata. Added source consists of the visual-story component/style and standalone-brain metadata, plus the new static image. No prior source file was removed.

All **182 existing files** under `app/`, `lib/`, `db/`, `public/` and owner-component paths remain byte-identical to 0.9.17. The main `HaloDeskLanding.tsx`, original hero stylesheet and motion/path files, and the finite `business-brain-sequence.ts` helper also remain unchanged. The original hero and accepted story are preserved; the new section alone uses the new brain artwork.

The new WebP is **1,659 × 948**, has an alpha channel and is **232,092 bytes**. Its SHA-256 is `686ec1472203e5e9733b601b5e05a512e3071b44c474536f18a702dca670017c`. Browser inspection confirmed a decoded native width/height of 1659/948. The generation prompt and encoding details are retained in [ASSETS-v0.9.18.md](ASSETS-v0.9.18.md).

## Cloud browser observations

The temporary preview used the actual components, CSS and static artwork. Its landing harness supplies safe local sample responses for preview endpoints. No real business analysis or OAuth flow was submitted.

Observed:

- The unchanged original hero, then navigation to the updated Business Brain.
- Brain-only opening with decoded high-definition artwork, followed by a single selected feature.
- An open source-to-review-to-knowledge illustration for sync, with layered source pages, a clock, data paths and a knowledge stack.
- An open correction cycle around a knowledge network, including the missing detail, added fact, owner review and filled connection. Manual Next step in the exact downloadable HTML progressed through these states in order.
- The retained staff-answer conversation representation, separate from the source and cycle treatments.
- Desktop presentation and the 320px responsive preview. The smaller viewport uses a compact active-scene brain header and scaled headline. Inspected client/scroll widths match at 1348px on desktop and 303px in the 320px frame after scrollbar space; a single detail panel was present during selection.
- Scene-entry overflow is clipped, and the diagram labels scale for small screens. Image-ready playback, finite completion and local controls remain usable.
- The exact **577,020-byte** portable HTML opens with its embedded image and initial markup. Its client reuses the same data URI. It contains one embedded WebP and no external script or stylesheet dependency.

Normal viewport screenshots and DOM/state observations were used for visual QA. No browser screenshot is included as a deliverable.

## Limits

These are illustrative business workflows, not a measurement of AI answer quality or a real sync operation. They do not add a new model, automatic chat-history import, autonomous knowledge-gap discovery, live inventory or new owner permissions. The backend and existing prerequisites are retained. Production OAuth, real catalog sync and customer conversations need their own operational validation.

No new environment variable, dependency or database migration is required for this update.
