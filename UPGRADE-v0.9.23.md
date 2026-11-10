# HaloDesk 0.9.23 — Focused marketing landing

The main page now leads with trying HaloDesk on the visitor’s own business information. Detailed product explanations are available without requiring every visitor to scroll through them.

## What changed

- One consistent primary action, Try my AI, in navigation, the website form and later calls to action. Existing Sign in remains available. The hero’s approved headline, layout, artwork, file-upload panel and grid reveal are retained; its supporting copy is shorter.
- A clearly labeled, interactive scripted sample shows the conversation style. It is not a live AI response or a customer testimonial. Real business answers still come from the existing website/file → review → chat workflow.
- The original product artwork and setup/takeover/summary tour are preserved behind Explore setup, human takeover and summaries.
- A compact Business Brain overview uses the approved HD neural image and calibrated knowledge lights. Three benefit selectors highlight the corresponding brain areas. Watch how it works loads the complete previous animated walkthrough on request, including scene-level scrolling, camera transitions, five-second autoplay, Pause and Replay.
- Illustrative price cards and billing toggles have been replaced by a truthful private-preview offer while plans are being finalized. No billing or entitlement logic was changed.
- Five collapsed FAQ answers cover setup, missing details, publishing, human takeover and the next step after testing. Admin login is removed from the public footer; its route and access controls are unchanged. Replay intro is a quiet footer control.
- Save this AI appears in a reviewed private chatbot, then opens the existing Google/Facebook/email sign-in choices. The visitor must still import the reviewed preview into their workspace and approve publication. Saving does not silently publish or bypass OAuth protections.
- New brand/arrow SVGs render consistently without an external icon font, image download or SDK.

## Install

Use the full project or merge the marketing components, lib/marketing-sections.ts and public/halodesk-marketing/app.js together. Run npm ci if dependencies are missing, then npm run build. Upgrading from 0.9.22 needs no new dependency, database migration or environment variable. Keep existing credentials and provider settings.

The accompanying single-file HTML is a complete design/interaction preview with embedded assets. Website scans still need the deployed Next.js server. Its authentication controls continue at the hosted owner-login page; local-file forms do not POST directly into cross-origin OAuth endpoints.

No live deployment was performed as part of this source delivery.
