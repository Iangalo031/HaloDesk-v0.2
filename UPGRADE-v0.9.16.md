# HaloDesk 0.9.16 — Original neural brain and clearer feature examples

This corrects the rejected 0.9.15 landing direction. The accepted 0.9.14 hero, story, benefit strip, pricing and closing content are restored. The hero artwork, tech-grid reveal, calibrated neural paths and existing preview controls are unchanged. Desktop and mobile navigation link to the new Business Brain section.

## What visitors see

The section uses the **same neural-brain artwork as the original hero** at a larger size. Three floating sample panels surround it on desktop; mobile uses a large brain followed by three accessible feature tabs and one readable panel at a time.

| Feature | Illustrated example | Actual capability boundary |
| --- | --- | --- |
| Business Data Sync | A website color detail changes, is read, reviewed and refreshed | Manual, daily, every-other-day, weekly and monthly options already exist. Source refreshes are snapshots, not live inventory guarantees. |
| Adopt answers from chats | A helpful staff reply becomes a suggestion, is reviewed and adopted | Learning is opt-in and applies to new human staff replies after activation. Owner review remains the default. This does not import old chats or learn facts from AI/customer claims. |
| Continuous improvement | An owner notices a missing size-guide detail, adds verified information and publishes it | The owner can use conversations, sources and saved answers to improve knowledge. This release adds no autonomous gap detector, accuracy score or model training. |

Connection signals follow the selected feature and the hero's existing neural routes. The examples advance once on first view, can be paused/replayed, stop offscreen or when the page is hidden, and respect reduced-motion preferences. Keyboard navigation supports the arrow keys, Home and End.

All examples are labeled illustrative and run locally. Changing their sample refresh schedule never changes an owner's settings, runs a scan or calls the AI.

## Retired designs

The A/B/C story chooser, replacement-story components, extra FAQ/copy revisions and separate organic-brain image from 0.9.15 are removed. The old `/design/story` URL redirects to `/#businessBrain` so earlier review links still lead somewhere useful. The original cinematic story is retained exactly.

Open **HaloDesk-v0.9.16-Business-Brain-Preview.html** separately in a browser to inspect just the corrected section. Its scripts, styles, initial content and original brain image are embedded. No npm or server is needed for this preview; its HaloDesk links open the existing website.

## Install

1. Extract the full project into a clean folder. Preserve your existing `.env.local`, Netlify variables and database credentials.
2. Run:

   ```powershell
   npm.cmd ci
   npm.cmd test
   npm.cmd run build
   ```

3. Deploy the corrected source to the existing Netlify site when ready. Check the landing hero, Business Brain navigation, three example panels, the retained story and existing preview controls.

**No new database migration, environment variable or package dependency is required.** If upgrading from before 0.9.14, install its missing migration and prerequisites as described in README. The AI model, chatbot response logic, image-identity fixes, sync worker, owner dashboard and OAuth flows are unchanged.

This is a prepared source/design update. No production deployment or database change was performed. See [VERIFICATION-v0.9.16.md](VERIFICATION-v0.9.16.md) and [ASSETS-v0.9.16.md](ASSETS-v0.9.16.md).
