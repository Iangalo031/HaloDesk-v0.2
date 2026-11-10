# Verification — HaloDesk 0.9.24

## Automated checks

- `npm test`: 40 Node/security tests and 416 integration tests across 27 Vitest files passed; 456 total, zero failures.
- `npm run build`: Next.js 16.4.3 production compilation, TypeScript checks and 18 prerendered pages passed.
- The portable HTML JavaScript passes `node --check`. Its four original WebP images, CSS and interaction scripts are embedded locally.

These checks cover existing behavior. Browser measurements below verify the corrected layout; no implementation-mirroring CSS tests were added.

## Browser layout checks

The cloud browser reproduced the original defect at a 1,920 px framed viewport: the preview-offer heading began at 0 px. After the fix, each tested inner container was centered, with no horizontal document overflow.

| Requested CSS viewport | Document width after scrollbar | Main content width | Main content left edge | FAQ width |
| --- | ---: | ---: | ---: | ---: |
| 390 px | 375 px | 335 px | 20 px | 335 px |
| 768 px | 753 px | 691.55 px | 30.72 px | 691.55 px |
| 1,920 px | 1,905 px | 1,200 px | 352.5 px | 790 px |
| 2,560 px | 2,545 px | 1,200 px | 672.5 px | 790 px |

Measurements covered the product demo, Brain overview, preview offer, FAQ and final CTA. Centering error was below 0.01 px. The phone offer uses a single column. The final CTA label computes to a centered block. Desktop and phone screenshots were visually inspected.

The exact exported HTML was opened separately in the browser, and its Get started navigation reached the corrected offer. At a 1,348 px document width its main content measured 1,200 px, starting at 74 px; its 790 px FAQ was also centered. No horizontal overflow. The console showed browser-extension metadata errors, with no application-origin errors observed during this check.

The framed wide-screen checks use a scaled display around a native CSS-width iframe. They verify responsive browser layout, not physical mobile hardware or touch performance.

## Integrity and scope

All 180 existing files under `app/`, `lib/`, `db/`, `public/` and `components/owner/` remain byte-identical to the saved 0.9.23 ZIP. The hero markup and original `halodesk-landing.css` also remain byte-identical. No original source file was removed and no dependency was added.

The source archive is checked for CRC errors and byte-compared with the working source. Dependency directories, build output, local environment files, logs and the internal QA harness are excluded. The standalone HTML is approximately 1.10 MB.

This is a source and preview delivery. No production deployment, database migration, provider sign-in or paid AI request was performed. Existing scan, chat and OAuth backend behavior was not changed.
