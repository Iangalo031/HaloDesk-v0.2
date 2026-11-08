> **Current handoff: HaloDesk v0.9.9.** The live diagnostic identified `identityCheck: expiry` for a USER token. Token expiry normalization now supports zero/unreported dates and canonical numeric-string seconds; finite expiry/data-access deadlines stay enforced, and local authorization is capped at 60 days. App, USER type, subject, browser/state and account-linking checks remain; is_valid must be literally true. Exact original raw timestamps were not logged, so do not claim that a particular representation was observed live. Validation: 40 security tests, 273 integration/UI tests and production build. Deploy, start a fresh Facebook flow on the custom owner-login page, and verify the final return to setup/dashboard. If another error appears, use its new sanitized reference/expiryReason. No new migration or model/design change.

> **v0.9.8.** Safe callback diagnostics and read-only schema checking through the v0.9.5 foundation. See UPGRADE-v0.9.8.md.

> **v0.9.7.** Netlify OAuth public-origin fix. Both provider flows handle rewritten internal request URLs without accepting alias/cross-site initiation or untrusted forwarded hosts. Browser-bound state, token checks, PKCE/nonce and linking checks remain. No new migration.

> **v0.9.6.** Landing-page Sign in and direct Google/Facebook buttons are implemented, with provider icons also on the owner login page. Start free goes to the account flow. Configuration is documented in UPGRADE-v0.9.6.md; v0.9.5 remains the required database/OAuth/channel foundation. No new migration. Keep the approved purple hero and existing website/file previews.

> **Current handoff: HaloDesk v0.9.5.** OAuth onboarding and channel messaging are implemented in source; follow UPGRADE-v0.9.5.md for the migration, environment variables, provider app setup and real-account acceptance test. Do not describe live Google/Meta approval or delivery as verified until that test passes. The model and approved v12.6 landing remain preserved. Sync Business Data from v0.9.4 is included. The user's requested admin usage/storage monitoring is still a follow-up; it was not added in this OAuth update.

> Historical handoff/merge notes. For the current v0.5 implementation and setup, read README.md and DEVELOPMENT-REPORT.md.

# ChatGPT Work — next implementation phase for HaloDesk

## Starting point

This package contains the uploaded HaloDesk source (whose `package.json` identifies **v0.4.2**, despite the uploaded ZIP filename `HaloDesk-v0.2.zip`) plus the approved **v12.6** public landing page now merged into Next.js at `/`.

**The v12.6 visual design is approved. Do not redesign or replace it.** Preserve the futuristic tech-grid intro, 3D graphics, website-paste CTA, native Upload Files panel, live demo indicator, three-step story, and Free/Growth/Scale pricing display.

## Task for Work

1. Run dependency installation, TypeScript typecheck, security tests and Next production build in a fully provisioned environment. Resolve any compatibility problems without changing the visual design.
2. Verify the landing page on desktop, tablet, and mobile; verify all existing owner/admin/login routes and database-backed features remain functional.
3. Develop a **secure, limited public preview** flow for website information extraction. Never claim extraction of a pasted URL unless it actually occurred. Validate URL input, guard against SSRF and unsafe redirects/private IPs, add rate limiting and request budgets, and do not expose OpenAI API keys in browser code.
4. Allow users to preview file import, but require appropriate authentication before saving extracted business knowledge. Integrate PDF, DOCX, XLSX/CSV, TXT, and image parsing with the already-existing authenticated owner Smart Import API, preserving review-before-publish safeguards.
5. Keep the public demo clearly labeled as sample until it uses actual business knowledge. Hook up the real chatbot, booking flows, summaries and handoff only after safe validation and tenant isolation.
6. Add regression tests. Do not perform database migrations, production deployments, or modifications to production data without user approval.
7. Report which interactions are real vs simulations, and what still needs implementation.

## Files to inspect first

- `app/page.tsx`
- `components/marketing/HaloDeskLanding.tsx`
- `components/marketing/halodesk-landing.css`
- `public/halodesk-marketing/*`
- `components/SmartImport.tsx`
- `app/api/owner/import/route.ts`
- `app/api/chat/route.ts`
- `MERGE-v12.6-README.md`

## Important

The approved v12.6 marketing prototype is integrated as a trusted static HTML fragment inside a React component to maintain fidelity. Its scripts currently initialize the landing demo, but this does **not** mean production AI, public file upload, scraping, billing, or email is fully connected.
