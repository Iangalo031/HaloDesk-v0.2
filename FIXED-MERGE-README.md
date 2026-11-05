> Historical handoff/merge notes. For the current v0.5 implementation and setup, read README.md and DEVELOPMENT-REPORT.md.


# HaloDesk v12.6 — Corrected Next.js Merge

## What broke in the previous merge

The legacy `app/globals.css` has an unscoped `.hero-visual` style. It imposes
`max-width:460px`, white `background`, border, padding, radius, shadow,
margin and rotation on the approved v12.6 decorative backdrop. This produced
the huge white rectangle and displaced art seen in the November 5 screenshot.
The legacy `.hero` also injects a 45px gap. The marketing `.site-shell` was
capped at 1600px, clipping the background on wider screens. The animated grid
was weak under those opaque surfaces.

## Fix scope

- Only `components/marketing/halodesk-landing.css` changed for layout/effects.
- Added source regression test `tests/marketing-css-regression.test.mjs`.
- Full-width hero shell with content centered by the existing 1300px padding.
- Explicit white-card style reset for the cinematic background image.
- Preserved the original v12.6 tech-grid canvas, its sequencing, upload files
  interface, floating chatbot, pricing, Next.js routes and owner/admin logic.
- Added very faint CSS grid fallback under the animated canvas.

## Existing project install

Apply the PATCH zip to your current HaloDesk project root (back up first),
keeping your `.env.local` and database files untouched. Restart `npm run dev`
and use a hard browser reload (Ctrl+Shift+R).

## Verification

`npm run test:security` runs static regression tests. A browser-rendered
reconstruction of the merged marketing HTML/CSS/JS was checked on desktop and
mobile; this is not a substitute for testing the full Next production build.
Do not consider authenticated import/AI responses live just because the
marketing simulation works.
