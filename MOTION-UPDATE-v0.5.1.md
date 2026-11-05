# HaloDesk v0.5.1 — tech-grid intro + brain neuron lights

> Superseded by v0.5.2. Its outline effect and guessed neuron routes were replaced to match the approved reference. Follow MOTION-UPDATE-v0.5.2.md.

This update keeps the approved v12.6 layout, colors and all three original artwork files. No API, database or billing behavior changes.

## Changes

- Motion now starts in the React layout lifecycle rather than waiting for a separately downloaded marketing script. Development Strict Mode cleanup cannot leave a second animation controller running.
- Every visible intro element has a separate blueprint/outline trace, dashed technical grid and scan. The final interface resolves over that trace. The trace is outside the element being revealed, so clipping the element cannot hide its trace.
- Text outlines copy the real element's computed typography. Decorative copies do not duplicate IDs/labels or disable the actual controls.
- A page opened in a background tab waits until it becomes visible. Below-the-fold content reveals when first viewed. Replay intro remains available.
- The existing brain artwork has an SVG light layer aligned to its original 997 × 463 coordinate space. One light follows a branch from its base through successive nodes toward the top, pauses briefly, and continues on the next branch. Six branches form a roughly 9.6-second loop.
- The neuron layer scales and floats with the existing artwork. It does not change the image or replace the hero. Animation work pauses while the tab is hidden, and reduced-motion preferences are respected; an explicitly requested replay is still available.
- Interrupted intros fail open and restore the real content rather than leaving it invisible.

## Update locally

Keep your existing `.env.local` and development database. Stop your old development server, extract this project, and run:

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000` and use a hard refresh (`Ctrl+F5`) if the old page is cached. The decorative animations do not require an AI API key. This visual update adds no database migration; the existing v0.5 setup requirements still apply to real AI/business features.

For a manual frontend-only merge into v0.5, the runtime changes are in:

- `components/marketing/HaloDeskLanding.tsx`
- `components/marketing/marketing-motion.ts` (new)
- `components/marketing/halodesk-landing.css`

The old `public/halodesk-marketing/motion.js` is retained for legacy standalone references but is no longer loaded by the Next.js homepage. The full package also includes the updated test dependencies and regression tests.

## Verification

- All 40 existing security/source tests and 38 behavior tests pass: **78 total**, including eight new motion regressions.
- TypeScript and the Next.js production build pass.
- The approved HTML/CSS and the compiled motion module were inspected in a focused browser fixture at desktop width and in a 390 px mobile viewport (375 px content after its scrollbar). No horizontal content overflow was observed in that mobile check.
- Outline geometry was inspected in a paused diagnostic blueprint frame, and the final layout was checked after completion. The actual app has no diagnostic controls or paused-frame styles.
- The production Next.js browser launcher remains incompatible with its injected command arguments in this environment. These motion checks used the same compiled motion code and landing markup in a static local QA fixture; live API behavior was not retested in a browser.
- All three artwork files and every backend route/library/database migration remain byte-for-byte unchanged from v0.5.

No deployment, production-data change or billing activation occurred.
