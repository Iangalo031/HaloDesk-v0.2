# Verification — HaloDesk 0.9.20

## Automated validation

- `npm test`: 40 Node/security tests plus 401 integration tests across 25 Vitest files passed, **441 total with zero failures**.
- The 18 showcase tests verify the visible, decoded brain plays first; the first chapter scroll skips its unfinished introduction; one scroll starts all four Sync beats without additional scroll; movement within a chapter does not scrub or restart it; later scroll cancels unfinished playback and starts the next chapter; returning replays a scene from its beginning; rapid skips mount only one panel; controls select scenes rather than beats; Pause/Resume, hidden-stage suspension, image readiness, local schedules, keyboard navigation, reduced motion, short screens, cleanup and boundary hysteresis work. Portable entry links and approved hero/story fixtures are also checked.
- `npm run build`: Next.js 16.4.3 production compilation, TypeScript validation and all 18 prerendered pages passed.
- The standalone preview has inline application JS/CSS and one embedded brain image; its compiled script passes `node --check`.

## Browser validation

The focused walkthrough, full landing and exported HTML were exercised in the cloud browser. The brain's drift and neuron animation run on their own after image readiness. A native scroll enters Sync; its source reading, review and refreshed result continue and complete without further scrolling. Replaying Sync and scrolling again before it finishes immediately enters the staff-answer scene at its first beat. Returning by scroll starts the earlier scene again. Each completed feature holds its result until the visitor chooses another scene; time does not automatically advance chapters.

The full landing pins its stage at the intended inset while preserving the original hero/story. Normal mobile behavior was checked at 390 × 844 CSS pixels: the feature, brain header, controls and scene navigation fit with no horizontal document overflow. At 320 × 640, the non-pinned view was exercised through Explore Business Sync. No application API request is needed for these illustrative examples.

The exported HTML is 596,199 bytes. It decodes the original 1659 × 948 brain and embeds that image once, reusing its data URL in the client render. No external script or stylesheet is required.

## Preserved scope

All 180 existing files under `app/`, `lib/`, `db/`, `public/` and `components/owner/` remain byte-identical to the saved 0.9.19 ZIP. The original main landing component, hero stylesheet and hero motion script are also byte-identical. The approved high-definition brain is reused unchanged.

The 0.9.19 per-frame scroll helpers and slider are removed. New code separates native chapter selection from the selected scene's autonomous clock. The SVG artwork's original time-based animations are restored. No dependency, environment variable, migration, model or backend behavior changes. No live deployment was performed; deliverables are the source ZIP and self-contained HTML. Browser screenshots remain internal QA.
