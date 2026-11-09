# HaloDesk 0.9.19 — Scroll & Dolly Business Brain

The approved 0.9.18 brain and visual stories are retained. The interaction follows the visitor's native page scroll instead of a timed tour.

## What changes

- Scroll down to advance; scroll up to reverse the same scene and knowledge state.
- The stage stays in view within a finite runway, then releases back into the landing page.
- The brain moves through a restrained dolly zoom, depth tilt and position changes. Source packets, scan movement and neuron highlights are also tied to position; they stop when scrolling stops.
- Business Data Sync, reviewed staff answers and the knowledge correction cycle remain separate, with at most one feature panel mounted.
- Chapter buttons, Previous/Next controls, a keyboard-accessible position slider, Back to start and Skip walkthrough provide direct routes through or out of the story.
- Native wheel, touchpad and touch scrolling are retained. No scroll-event prevention, page-wide inertia or scroll library is added.
- Reduced-motion preferences and viewports below 680 CSS pixels in height use a non-pinned manual step view. Information remains available without dolly motion.

## Deploy

Use the updated source, retain your existing environment settings and database, install the locked dependencies as usual, and run `npm run build`. This release adds no migration, secret, provider request or dependency. It does not require another catalog sync.

The supplied HTML preview is self-contained. Download it and open it in a browser to try the scroll sequence independently of Next.js or the deployed website.

## Preserved behavior

The original hero and story, source sync, gallery identity checks, owner dashboard, OAuth routes and selected AI model are unchanged. The new visuals use illustrative local data and do not change a real sync schedule, adopt a real answer or publish business knowledge. Staff-answer learning remains opt-in and uses new human replies after activation, with owner review by default. Website sync remains snapshot-based, not a live stock guarantee.
