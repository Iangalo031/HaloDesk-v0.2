> **Current v0.9.37 — Google login review copy, not published.** Start with [GOOGLE-LOGIN-v0.9.37-SETUP.md](GOOGLE-LOGIN-v0.9.37-SETUP.md). Google sign-in is the primary owner option when configured; new invited users go directly to business setup. Placeholder credentials are rejected. This package does not supply a Google client or activate public signup. See [UPGRADE-v0.9.37.md](UPGRADE-v0.9.37.md) and [VERIFICATION-v0.9.37.md](VERIFICATION-v0.9.37.md).

> **Previous v0.9.36.** Start with [START-HERE-v0.9.36.md](START-HERE-v0.9.36.md). Adds a clearer owner setup guide and enforced workspace-wide daily/monthly AI usage limits, with a Next.js 16.4.5 security patch. Apply [db/migrate-v0.9.36.sql](db/migrate-v0.9.36.sql) before the matching code. See [UPGRADE-v0.9.36.md](UPGRADE-v0.9.36.md), [LAUNCH-READINESS-v0.9.36.md](LAUNCH-READINESS-v0.9.36.md) and [VERIFICATION-v0.9.36.md](VERIFICATION-v0.9.36.md).

> **Previous v0.9.35.** Messenger checks the booking calendar directly, sends reviewed photos as attachments, and routes requests to agents in Live Chat. Apply [db/migrate-v0.9.35.sql](db/migrate-v0.9.35.sql) and follow [UPGRADE-v0.9.35.md](UPGRADE-v0.9.35.md).

> **v0.9.34.** Enable bookings for website services from one review. See [UPGRADE-v0.9.34.md](UPGRADE-v0.9.34.md).

> **v0.9.33.** Website sync prepares booking drafts alongside the website and portfolio review. See [UPGRADE-v0.9.33.md](UPGRADE-v0.9.33.md).

> **v0.9.32.** Messenger sends published work sample photos first. See [UPGRADE-v0.9.32.md](UPGRADE-v0.9.32.md).

> **v0.9.31.** Messenger handles informal English and Taglish requests for work samples. See [UPGRADE-v0.9.31.md](UPGRADE-v0.9.31.md).

> **v0.9.30.** Messenger checks the workspace calendar setup before opening a booking conversation. See [UPGRADE-v0.9.30.md](UPGRADE-v0.9.30.md).

> **v0.9.29.** Website sync finds portfolio pages and shows the captured work samples in Business Brain. Published photos can appear in Messenger. See [UPGRADE-v0.9.29.md](UPGRADE-v0.9.29.md) for deployment and rescan steps.

> **v0.9.28.** Messenger can send reviewed sample and product photos, check appointment times, and confirm bookings in the original conversation. Separate worker slots reduce waits between independent chats. Apply [db/migrate-v0.9.28.sql](db/migrate-v0.9.28.sql) before deployment if pending. See [UPGRADE-v0.9.28.md](UPGRADE-v0.9.28.md).

> **v0.9.27.** Edit or remove Business Brain information, reuse the same workspace for a different business, and send stock alerts in the customer’s website chat or Messenger thread. Apply [db/migrate-v0.9.27.sql](db/migrate-v0.9.27.sql) before deployment. See [UPGRADE-v0.9.27.md](UPGRADE-v0.9.27.md).

> **v0.9.26.** Fixes the Netlify channel worker startup failure that left Messenger messages queued. See [UPGRADE-v0.9.26.md](UPGRADE-v0.9.26.md) for deployment and a real Messenger test.

> **v0.9.25.** Live Chat requests route to an available agent, with alerts across the workspace and quote or callback follow-ups. Marketplace website imports guide sellers to their own catalog CSV. Pricing shows the proposed pilot and Scale plans. Apply [db/migrate-v0.9.25.sql](db/migrate-v0.9.25.sql) before deploying. See [UPGRADE-v0.9.25.md](UPGRADE-v0.9.25.md).

> **v0.9.24.** Corrects the landing alignment regression: shared centered content containers, responsive side gutters and a centered final CTA label. The approved hero, brain walkthrough, backend and dependencies are retained. No migration or environment change. See [UPGRADE-v0.9.24.md](UPGRADE-v0.9.24.md) and [VERIFICATION-v0.9.24.md](VERIFICATION-v0.9.24.md).

> **v0.9.23.** A clearer marketing landing: one primary website-preview action, shorter copy, a labeled sample conversation, optional product/brain tours, a compact Brain overview, private-preview offer and FAQ. Google/Facebook sign-in is offered when saving a reviewed preview; normal Sign in remains in navigation. Approved hero artwork, grid and five-second brain walkthrough are retained. No new dependency, migration or environment variable. See [UPGRADE-v0.9.23.md](UPGRADE-v0.9.23.md), [MARKETING-v0.9.23.md](MARKETING-v0.9.23.md) and [VERIFICATION-v0.9.23.md](VERIFICATION-v0.9.23.md).

> **v0.9.22.** Full landing smooth wheel/anchor scrolling and timed perspective camera entrances now accompany the existing Business Brain scenes. Scroll selects a complete scene; its five-second animation still plays autonomously. Knowledge lights and the approved hero/story are retained. Adds the pinned frontend dependency `lenis@1.3.27`; no backend, model, migration or environment change. The standalone HTML now previews the whole landing. See [UPGRADE-v0.9.22.md](UPGRADE-v0.9.22.md) and [VERIFICATION-v0.9.22.md](VERIFICATION-v0.9.22.md).

> **v0.9.21.** Each selected feature now illuminates its own stable area in the approved neural brain: Source knowledge, Team answers, or Reviewed updates. A labeled leader, colored nodes and a received-knowledge pulse make the relationship visible. Scene playback is shorter: five seconds instead of 10.2, with source reading starting after 800 ms. Scroll still selects whole scenes and each scene plays itself. Hero/story, backend and model are unchanged. No new dependency, migration or environment variable. See [UPGRADE-v0.9.21.md](UPGRADE-v0.9.21.md) and [VERIFICATION-v0.9.21.md](VERIFICATION-v0.9.21.md).

> **v0.9.14.** Product-bound galleries, selected-color photo checks, a clearer Business Brain, onboarding Guide and optional review drawers. Apply `db/migrate-v0.9.14.sql` after its v0.9.13 prerequisite, then deploy and resync. See [UPGRADE-v0.9.14.md](UPGRADE-v0.9.14.md) and [VERIFICATION-v0.9.14.md](VERIFICATION-v0.9.14.md).

> **v0.9.13.** Bounded product and variant galleries, on-demand photo browsing, photo coverage reports, and smaller database results for chats and sync polls. Apply `db/migrate-v0.9.13.sql` before deployment, then resync and publish. See [UPGRADE-v0.9.13.md](UPGRADE-v0.9.13.md).

> **v0.9.12.** Website scans support canonical www/apex robots redirects and return safe, specific read failures with a runtime reference. See [UPGRADE-v0.9.12.md](UPGRADE-v0.9.12.md). No new migration; the v0.9.11 schema remains required.

> **v0.9.11.** Text-first color matching, bounded selective photo estimates during website sync, and server-counted catalog totals. **Apply `db/migrate-v0.9.11.sql` before deployment**, then run a new website sync to populate the color index. See [UPGRADE-v0.9.11.md](UPGRADE-v0.9.11.md).

> **v0.9.10.** Public privacy and data-deletion instruction pages, with the approved HaloDesk contact email and footer links. Deletion requests are handled manually by email. See [UPGRADE-v0.9.10.md](UPGRADE-v0.9.10.md) for the Meta app fields and deployment steps. No new environment variable or database migration.

> **v0.9.9.** Facebook USER-token expiry metadata is normalized before validation: zero/unreported dates and canonical numeric strings are supported, finite expiry and data-access limits remain enforced, and stored authorizations have a bounded local deadline. See [UPGRADE-v0.9.9.md](UPGRADE-v0.9.9.md). No new migration. The user has since confirmed a successful owner login; public access still depends on Meta app publication and applicable access requirements.

> **v0.9.8.** Unexpected OAuth callback failures provide a support reference and a sanitized server diagnostic. The read-only Facebook schema check covers the v0.9.5 foundation. See [UPGRADE-v0.9.8.md](UPGRADE-v0.9.8.md).

> **v0.9.7.** Google/Facebook OAuth handles Netlify's internal request URL while enforcing the configured public browser origin and retaining state/cookie/token validation. See [UPGRADE-v0.9.7.md](UPGRADE-v0.9.7.md).

> **v0.9.6.** Landing-page Sign in and Google/Facebook buttons use the existing OAuth flow. See [UPGRADE-v0.9.6.md](UPGRADE-v0.9.6.md).

> **v0.9.5.** See [UPGRADE-v0.9.5.md](UPGRADE-v0.9.5.md) for Google/Facebook signup, trial workspaces, and Messenger/Instagram/WhatsApp connections. This upgrade requires the new database migration before deployment.

> **v0.9.4.** See [UPGRADE-v0.9.4.md](UPGRADE-v0.9.4.md) to enable and test Sync Business Data.

> **v0.9.3.** See [UPGRADE-v0.9.3.md](UPGRADE-v0.9.3.md) to test catalog links and product photos.

> **v0.9.2.** See [UPGRADE-v0.9.2.md](UPGRADE-v0.9.2.md) to open Test mode from the website preview.

> **v0.9.1.** See [UPGRADE-v0.9.1.md](UPGRADE-v0.9.1.md) for owner testing and preview limits.

> **v0.9.0.** See [UPGRADE-v0.9.0.md](UPGRADE-v0.9.0.md) for inline work samples and combined service replies.

> **v0.8.9.** See [UPGRADE-v0.8.9.md](UPGRADE-v0.8.9.md) for reviewed gallery links and readable service replies.

> **v0.8.8.** See [UPGRADE-v0.8.8.md](UPGRADE-v0.8.8.md) to try reviewed product photos in preview and live chat.

> **v0.8.7.** See [UPGRADE-v0.8.7.md](UPGRADE-v0.8.7.md) for receptionist presets, the owner and preview flows, and the v0.8.6 comparison.

> **Earlier: v0.8.4 — conversational guidance and opt-in availability alerts.** Start with [UPGRADE-v0.8.4.md](UPGRADE-v0.8.4.md). Alerts require a database migration, email configuration and explicit owner activation. Public website previews never subscribe visitors to alerts for scanned businesses.

> **v0.8.3.1 build upgrade fix:** Read [UPGRADE-v0.8.3.1.md](UPGRADE-v0.8.3.1.md). Includes inert replacements for files that older installations may retain.

> **Earlier v0.8.3 conversation refactor (release candidate).** Read [RELIABILITY-v0.8.3.md](RELIABILITY-v0.8.3.md) for changes, verification limits and the real-model comparison. Older feature notes below describe project history.

> **v0.7 Google owner sign-in and website/file beta:** See [GOOGLE-OWNER-v0.7-SETUP.md](GOOGLE-OWNER-v0.7-SETUP.md) for the local migration, Google callback and private preview limits.

> **v0.6 Facebook OAuth + owner login:** Start with [FACEBOOK-OAUTH-v0.6-SETUP.md](FACEBOOK-OAUTH-v0.6-SETUP.md). This release needs a staged development migration and your own Meta app configuration. Existing password login and approved v12.6 design are preserved.

# HaloDesk AI v0.5.1 — real extraction, tech-grid reveal and neuron lights

For this visual update, read `MOTION-UPDATE-v0.5.1.md`: the first-load tech-grid reveal is restored and the existing brain has sequential upward neuron lights.

The approved **v12.6 landing artwork, lavender palette, hero geometry, tech-grid animation and Free/Growth/Scale pricing** are retained. This is an updated Next.js project, not a public deployment or a finished production certification.

## What now works in source

- **Website → review → AI preview:** public HTML reader with DNS pinning, private-address and redirect checks, robots restrictions, page/byte/time budgets, durable request limits, one-hour private sessions, source excerpts and an editable knowledge review. “Try my AI” calls the server; it never substitutes a fictional business for a submitted URL.
- **Shopping follow-ups in the website preview:** selected public product pages and their structured variant data can supply size, color, price, and stock. Review or exclude the snapshot details before chatting. The server keeps the product and options through follow-ups, compares listed prices in the same currency, and labels the website snapshot. The preview can answer with partial matches or the product page when the public source lacks an exact match. Requires no additional database migration.
- **Public business details in the website preview:** the crawl prioritizes linked Contact and About or Bio pages. Review each public contact, explicit business role, team detail, or on-location policy against its source. Mixed questions can get a verified answer for one part and a specific next step for the other. Contact alternatives are supplied as evidence for a natural answer with source context. Rescan a website to use these facts in a new preview.
- **Website knowledge for general questions:** the preview and Business Brain retain bounded, readable text from public website pages. Approve the source pages once, then HaloDesk retrieves excerpts for customer questions and verifies quotes and links against that review. Published website imports supply knowledge to the live chat for that business. A new website publication replaces the previous website snapshot. Rescan and publish again to refresh it. Existing database migrations are sufficient. Retrieved excerpts add input tokens to the chat request.
- **Real files:** PDF selectable text, DOCX, XLSX, CSV, TXT, JSON and JPG/PNG/WebP vision inputs use the same import engine as the owner portal. The UI accepts one document or up to three images. Legacy DOC/XLS need conversion; scanned PDFs need clear image uploads. No PowerPoint/GIF support is advertised.
- **Review before publishing:** public review enables only a private chatbot. An authenticated owner must import that draft into their own workspace and separately approve it. All owner imports wait for review, including imports with no ambiguity. Draft edits have revision checks. Publishing the catalog and import result is transactional. Existing conflicts remain unchanged unless explicitly approved for update.
- **Grounded replies:** the model writes natural responses using reviewed/published evidence and real tool results. The server checks evidence IDs, links, contact details and numeric grounding. These checks do not prove every semantic claim; real-model evaluation is still required. Known parts of a mixed question should be answered before explaining a specific unknown.
- **Bookings:** existing staff schedules, timezone validation, real availability, exclusion constraints, calendar management, rescheduling and cancellation are retained. AI bookings now require a signed, five-minute customer confirmation. Replaying that confirmation cannot create a duplicate. The month grid bug that omitted most dates is fixed.
- **Inbox and summaries:** owner takeover/replies/resume are retained; human mode bypasses AI. A takeover during AI generation suppresses the pending AI reply. Owners can generate cached summaries from the actual tenant transcript.
- **Knowledge management:** editable published FAQs/policies, Smart Import corrections, future-message Learning Center and audit history. Learning remains opt-in and requires owner approval by default.
- **Access limits:** admin-managed seven-day trials (30 distinct AI conversations), Free 30/month, Growth 1,200/month, Scale 5,000/month. Existing businesses keep their previous 150 daily AI-request limit until explicitly assigned a plan. That daily safety cap also applies to assigned plans. Human inbox access remains available after an AI cap/trial expiry. No checkout or billing is active.
- **Existing authentication:** owner memberships, forced password changes and platform admin authentication retained. Revocation now deactivates membership while preserving import audit history.

## Start on a development database

Use Node **22.16+ or 24 LTS**, with the same Next.js version retained from the upload.

```powershell
npm ci
Copy-Item .env.example .env.local
```

Keep your own existing `.env.local` if it already exists. Add credentials there; never put them in browser code or share them in screenshots.

For an **existing database**, apply only migrations that have not yet been installed, in the order below. Upgrading from v0.9.14 through v0.9.17 to v0.9.18 requires no new migration. Upgrading from v0.9.13 requires `db/migrate-v0.9.14.sql`. Older installations must first install the missing prerequisites below. Do not rerun `schema.sql` on an existing database. No production migration was run during this development work.

For a completely empty disposable database, use this order:

1. `db/schema.sql` (includes an explicitly named sample dental tenant).
2. `db/migrate-v0.3.sql`.
3. `db/migrate-v0.4.sql`.
4. `db/migrate-v0.4.2.sql`.
5. `db/migrate-v0.5.sql`.
6. `db/migrate-v0.6.sql`.
7. `db/migrate-v0.7.sql`.
8. `db/migrate-v0.8.4.sql`.
9. `db/migrate-v0.9.4.sql`.
10. `db/migrate-v0.9.5.sql`.
11. `db/migrate-v0.9.11.sql`.
12. `db/migrate-v0.9.13.sql`.
13. `db/migrate-v0.9.14.sql`.

Set `DATABASE_URL`, `OPENAI_API_KEY`, `ADMIN_PASSWORD` (at least 12 characters) and a random `ADMIN_SESSION_SECRET` (at least 32 characters). Choose models available in your OpenAI account. Set `HALODESK_PUBLIC_PREVIEW_ENABLED=true` only in the development environment when ready to exercise live previews. It is off in the example configuration.

`HALODESK_TRUST_PROXY` must match an ingress that overwrites its client-IP header (`netlify` or `cloudflare`). Leave it blank locally: anonymous requests then share a conservative source limit. Set provider spending caps and deployment ingress limits before launch.

```powershell
npm run typecheck
npm test
npm run build
npm run dev
```

Visit `http://localhost:3000`, `/login`, and `/owner/login`. The existing administrator provisions owners and assigns businesses. Google beta enrollment requires an invitation. Facebook sign-in uses the configured Meta app. Payment collection is disabled.

## Exercise the live workflow

1. Paste a public business website, or choose a supported business file. The page discloses AI processing; file upload requires explicit permission acknowledgement.
2. Review source text and every extracted field. Correct or remove uncertain facts, including ambiguous currencies. Approve the private preview.
3. Ask a service/price question and an unknown question. The unknown answer must refer to staff. Public previews cannot book appointments or contact staff.
4. Sign in as an owner, select an assigned business, and choose **Use reviewed website / file preview** in Smart Import. Review again, resolve desired conflicts, and explicitly publish.
5. Confirm business hours, service prices/currencies/durations and staff schedules. New businesses have no default service and their placeholder hours are not treated as verified.
6. Test `/b/YOUR-SLUG`: availability, the booking review and confirmation, inbox takeover, staff reply, return to AI, reschedule/cancel, and conversation summary.
7. In the admin business screen, explicitly assign trial/plan limits if wanted. This changes access only and never charges money.

## Facebook and blocked websites

Facebook domains and short links use the separate [authorized Meta Page connection](FACEBOOK-OAUTH-v0.6-SETUP.md). The website crawler rejects them, including redirect targets. Owners can also upload their own Page screenshots, menus or documents.

JavaScript-only sites, robots exclusions, login walls, unavailable IPv4, blocked responses or unreadable pages may prevent extraction. These produce a real error and an upload alternative. The landing’s **Try an example** control remains a clearly labeled fictional, scripted example, separate from real imports.

## Verification and remaining launch work

See `VERIFICATION-v0.9.18.md` for the current landing-page and interaction checks, and `VERIFICATION-v0.9.14.md` for the previous catalog/owner-workspace changes. `DEVELOPMENT-REPORT.md` retains earlier history. External OpenAI/Neon/mail services were not exercised with live credentials in this update; production end-to-end validation remains necessary.

The pricing amounts remain the approved illustrative marketing display. They are not active billing rates. The privacy page remains marked as an incomplete policy template.
