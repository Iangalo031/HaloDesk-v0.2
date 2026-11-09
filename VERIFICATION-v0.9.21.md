# Verification — HaloDesk 0.9.21

## Automated checks

- `npm test`: 40 Node/security tests plus 403 integration tests across 25 Vitest files passed: **443 total, zero failures**.
- The 20 showcase tests retain whole-scene scroll selection, autonomous playback, immediate skips, replay, Pause/Resume, hidden-stage suspension, media readiness, keyboard navigation, local-only examples and accessible fallback coverage. New checks verify exactly one named knowledge area is active per feature, area anchors remain fixed during playback, the reviewed-update pulse is staged correctly, source reading starts after 800 ms, and the feature completes after the configured five-second sequence. Hero/story fixtures remain unchanged.
- `npm run build`: production compilation, TypeScript and all 18 prerendered pages passed using Next.js 16.4.3.
- The standalone HTML's compiled JavaScript passes `node --check`; application JS/CSS are inline and the brain image is embedded once.

## Browser checks

The focused component and exact exported HTML were opened in the cloud browser. Source knowledge illuminates the cyan area, Team answers selects the upper lilac area, and Reviewed updates selects the lower mint area. The selected area's label and annotation leader remain tied to the existing illustration; the final glow remains after playback. The source feature completes autonomously after a native scene scroll, with no frame slider or extra scroll needed for its individual steps.

The 390 × 844 mobile layout was inspected: the compact brain retains its selected colored light, its corresponding knowledge name remains visible beside it, detailed SVG annotations are hidden at this size, and document width matches scroll width. The staff-answer and reviewed-update desktop states were also inspected. No new remote image or business API request is required by the overlays.

The final self-contained HTML is 609,428 bytes. Its original brain decodes at 1659 × 948 pixels. The three area glows are inline SVG, not new image files. The timing claims describe configured animation pacing, not page-load speed or backend performance.

## Preserved scope

All 180 existing files under `app/`, `lib/`, `db/`, `public/` and `components/owner/` were compared with the saved 0.9.20 ZIP and remain byte-identical. The original main landing component, hero stylesheet and hero motion script are also unchanged. No source file was removed. The approved brain raster is reused unchanged.

The knowledge areas are an illustrative marketing map, not physical storage addresses or model internals. This release has no model, backend, dependency, migration, secret or environment-setting change. The source ZIP and standalone HTML are the deliverables; no live deployment was performed. Browser screenshots remain internal QA.
