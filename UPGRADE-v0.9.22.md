# HaloDesk 0.9.22 — Full landing dolly

The previous release had a small local brain zoom but no landing-level smooth wheel controller. Its downloadable preview also showed only the Business Brain. This release connects the full landing to a document-based smooth scrolling engine and adds more visible timed camera moves.

## Behavior

- Desktop wheel input eases toward its destination; navigation anchors use the same controller. Native document coordinates and sticky positioning are retained.
- Brain, Data Sync, Staff Answers and Improvement each have a distinct 0.7–0.75 second depth/pan entrance. Scroll chooses the chapter; the feature then plays its existing five-second example without requiring additional scrolling.
- Next/Previous and chapter buttons update both the chapter and the scroll engine immediately, preventing old inertia from pulling the page back.
- Story and pricing/closing sections enter with a short perspective move. Returning from above replays the entrance in the corresponding direction after the section has fully left the viewport.
- Native touch remains enabled. Reduced-motion preference disables the smooth controller and camera movement. Chat/file dialogs retain their own scrolling; background scroll pauses while the page is locked.
- Existing Pause, Replay, reverse chapter navigation and the three brain knowledge lights are retained. The original hero markup, hero stylesheet, grid motion and story contents are preserved.

## Upgrade

1. Use this complete project or merge the changed marketing components, test, package.json and package-lock.json together.
2. Run `npm ci` to install the pinned `lenis@1.3.27` dependency, then `npm run build`.
3. Keep the existing environment configuration and database. No new variable or migration is required when upgrading from 0.9.21.
4. Deploy through your normal Netlify workflow when ready. This delivery does not update the live site.

The accompanying Full Landing Dolly Preview HTML includes the full original hero, brain sequence, story and pricing. It contains its images, CSS and JavaScript in one file. Business scanning, authentication and other server operations still require the actual Next.js application; the HTML is a design/interaction preview.

## Changed source

- `components/marketing/landing-dolly.ts`: document smooth-scroll lifecycle, anchor control, modal/reduced-motion safeguards and chapter jump adapter.
- `LandingDollySurface.tsx` and `landing-dolly.module.css`: section camera entrances and reduced-motion behavior.
- `HaloDeskLanding.tsx`: mounts the controller and wraps the existing story/closing islands without changing their inner content.
- `BusinessBrainShowcase.tsx` and its CSS: a dedicated camera layer inside the stable stage.
- `use-brain-chapters.ts`: synchronizes chapter buttons with the active page controller.
- `tests/integration/landing-dolly.test.ts`: controller lifecycle, nested controls, preference changes, reverse entrance and navigation regression checks.

All 180 existing files under app, lib, db, public and components/owner remain byte-identical to 0.9.21. No model, business extraction, stock logic, API or owner dashboard behavior was changed.
