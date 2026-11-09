# HaloDesk 0.9.18 — Clearer graphics and three distinct visual stories

This replaces the low-resolution crop used by the Business Brain showcase and gives the three features their own visual interpretation. The original hero and accepted story are unchanged.

## What changed

| Feature | Visual interpretation | What it explains |
| --- | --- | --- |
| Business Data Sync | Layered source pages, a schedule clock, a review checkpoint and an updating knowledge stack | New source information is read, reviewed and refreshed into business knowledge. |
| Adopt answers from chats | A customer question, human staff reply, owner review and a saved answer | A verified staff answer can become useful knowledge for later customers. |
| Continuous improvement | An open correction loop around a faceted knowledge network with a missing connection | A gap noticed in a conversation can be corrected and reviewed before the network gains that detail. |

Sync and improvement use open SVG illustrations, not speech bubbles or repeated app-window frames. The staff-answer example retains a conversation because it explains that feature directly. The presentation uses larger editorial headings, less framing and clearer scene-specific hierarchy.

The new standalone neural-brain artwork is **1,659 × 948 pixels**, rendered afresh in the same violet/periwinkle visual family as the hero. It is no longer a magnified crop of a small part of the hero. The production WebP is 232,092 bytes, preserves transparency and uses lazy loading with asynchronous decoding. Small light accents align with real bright nodes in the new image. The hero's own image and calibrated animation remain untouched.

## Sequence and controls

Automatic playback waits for the brain image to load and decode, so the opening does not run ahead of the artwork.

The existing brain-first sequence stays: introduction → sync → staff knowledge → improvement → completion. Only one detail scene is mounted at a time. Each feature builds over four beats, exits before the next, and keeps Pause, Resume, Replay and Next step controls. Keyboard chapter selection, offscreen/hidden pause, handoff pause and reduced motion remain supported.

On mobile, the opening uses the large artwork; active scenes use a compact brain header and one selected illustration. The headline scales to the viewport, and horizontal scene entrances are clipped to prevent a transient scrollbar.

The examples are illustrative. They do not scan a website, call the AI, change a real sync schedule or publish owner data. Website sync remains a source snapshot. Staff-answer learning is still opt-in for new human replies after activation, with review by default. The correction loop does not imply automatic chat-history training or an autonomous knowledge-gap detector.

## Preview and install

Download **HaloDesk-v0.9.18-Business-Brain-Visual-Preview.html** and open it in a browser. It embeds its image, initial content, styles and scripts. The image bytes appear once and are reused by the client. No local server or npm setup is needed for this preview.

For the full project, extract the package into a clean folder and preserve your existing `.env.local`, Netlify settings and database. Then run:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
```

**No new environment variable, database migration or dependency is required.** Existing prerequisites through 0.9.14 still apply to older installations. The chatbot model, extraction, catalog sync, photo identity, owner dashboard and OAuth code are unchanged.

No live deployment or database mutation was performed while preparing this update. See [VERIFICATION-v0.9.18.md](VERIFICATION-v0.9.18.md) and [ASSETS-v0.9.18.md](ASSETS-v0.9.18.md).
