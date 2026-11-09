# HaloDesk 0.9.14 — product photo identity and a clearer Business Brain

## Install on your existing project

1. Keep your current `.env.local`, Netlify variables, hostname and database. This package contains source code, not your credentials.
2. Open **Neon → SQL Editor**, select the HaloDesk database/branch used by `DATABASE_URL`, and run **`db/migrate-v0.9.14.sql`**. It replaces small JSON helper functions and adds no table or image storage. It is safe to reapply. It requires the v0.9.13 migration and earlier prerequisites listed in README. Do not rerun `schema.sql` on an existing database.
3. Replace the project source with this package and run:

   ```powershell
   npm.cmd ci
   npm.cmd test
   npm.cmd run build
   ```

4. Deploy to your existing Netlify site. No new environment variable, AI model or media subscription is required.
5. Open **Business Brain → Add sources → Website → Sync now**. Review and publish the run if requested. This refreshes old product records with explicit gallery ownership. For the landing-page preview, create and approve a fresh scan. Start a new chat for the photo regression check; old messages can still contain old snapshot attachments.

No production migration, live business publication or Netlify deployment was performed while preparing this package.

## Product and color photos stay together

The reported conversation put Anna’s Tan image under the dalia body suit card. A read-only check of the two public product pages found different, correctly paired URLs: dalia uses the `baruray` media route, while Anna uses `recovery-roller`. That check establishes what the public pages currently expose; it does not prove whether the original production error came from a stale record, response cache or UI state.

This release enforces the association at multiple boundaries:

- Captured galleries record their owning product URL. A gallery whose recorded owner belongs to another product is excluded. Legacy detail-page galleries can be checked against their source URL; unbound listing galleries need a fresh sync.
- Every gallery page returns a schema version and its product URL. Both server and client verify these before displaying photos. A gallery reference that requests another product cannot be restored under the current card.
- The selected color photo is carried into the gallery request. It must be present in that product’s saved gallery; otherwise the UI keeps the product link and explains that its photos changed.
- Short follow-ups such as “Ano pa ang iba?” use an exact listed color named in the grounded answer. A reply naming Dirty White starts with that paired photo instead of silently defaulting to the main/Black photo. This does not convert an appearance estimate into a verified merchant color or stock claim.
- Opening another product remounts the viewer with its own identity. Closed viewers ignore late responses. A source image failure keeps the product link available.
- The public metadata endpoint explicitly declares the product, page offset, selected photo and schema in `Netlify-Vary`. Saved gallery references use a new schema query, and legacy/mismatched response bodies are rejected. This is cache isolation and validation, not evidence that Netlify’s default cache ignored query parameters.

These checks enforce recorded product identity. They cannot prove that a merchant uploaded the correct image or labeled every photo accurately. Original image bytes and semantics are not reanalyzed on every chat message.

## A simpler owner workflow

**Business Brain** now has distinct sections:

| Section | What the owner sees or does |
| --- | --- |
| Overview | Published counts, captured business contacts with source links, pending drafts and source/photo checks |
| Add sources | Website, Catalog CSV, and Documents & photos, with published source-page links |
| Products & services | Searchable, paginated product records; open an item to review its source, photos, listed sizes/colors, size-chart text and captured offers/variants |
| Saved answers | Read, search, add or edit verified business answers and policies |
| Improve answers | Review optional suggestions from new staff replies; add missing facts directly in Saved answers |

The empty, permanently visible **Setup Copilot** panel is replaced by a **Review imported details** side drawer. It opens after an explicit import action or when the owner chooses Review draft. Closing it preserves the draft. Corrections and publishing remain separate actions, and publishing still needs approval. A website scan’s primary action saves new settings and starts the scan; “Save schedule only” remains available separately.

There is no automatic nuisance popup. The **Guide** button explains the current area and links to the relevant steps. First setup follows **Your business → Add information → Test your AI → Connect**. New workspaces land on Business Brain’s sources section, so the owner can supply knowledge before connecting a channel.

Saved answers fill missing business knowledge; they are not per-phrase model training. Staff suggestions stay optional. Existing automatic low-risk approval, if explicitly enabled in the installation, is now disclosed accurately; its policy is unchanged. This release does not claim to identify or rank every unanswered customer question automatically.

Mobile navigation keeps Today, Inbox, Brain and Channels visible, with Calendar, Stock alerts and Settings under More. Review drawers support Escape, keyboard focus containment, background isolation and focus restoration. Existing route destinations are retained, and the bookable-services settings link now has a matching section anchor.

Retail customer chat uses product/size/color guidance instead of irrelevant appointment or medical copy. Industry-specific safety and booking behavior remain in place. HaloDesk branding, the approved landing design, OAuth routes and configured AI model are preserved.

## Transfer controls

- Neon continues to store photo URLs and small metadata, never image binaries or Base64 for galleries.
- The new owner catalog returns **20 compact records per page**. SQL removes full gallery arrays before results leave the database. Photos open on demand.
- Galleries remain capped at **24 captured references per product**, with **four metadata references per request** and only the current gallery image mounted. There is no new per-message crawl or vision call.
- Source/sync polling and existing bounded selective-color analysis remain unchanged. Inactive Brain sections do not initiate their own initial catalog/FAQ/import requests until opened.
- Source-site images still load from that site/CDN when viewed. A JoCollection legacy media cache miss may read its own database image bytes. This release does not replace the separate JoFitness transfer fixes or migrate its media.

See the v0.9.13 guide for existing scan, retention and selective-color budgets. Application metadata counters are not a Neon billing meter, and these tests do not establish a percentage reduction in production transfer.

## Check after deployment

1. In Products & services, find Anna and dalia body suit. Compare each product link, colors and gallery to its own public product page.
2. Ask for white products, then “Ano pa ang iba?”. When the reply names dalia Dirty White, its gallery should open on dalia’s Dirty White photo. Anna’s Tan photo must never appear under that item.
3. Open and close multiple product viewers. A stale or mismatched gallery should show a helpful message and product link, not another product’s image.
4. Create an import, close the review drawer, then reopen it. Confirm corrections remain a draft until explicitly published.
5. Check the onboarding Guide, source choices, product search, Saved answers and mobile More menu. Test chatbot, Settings and Channels links should target the selected business.
6. Compare real transfer trends after deployment. Testing chat should reuse published data rather than repeatedly running a full website scan.

Development evidence and its limits are in [VERIFICATION-v0.9.14.md](VERIFICATION-v0.9.14.md). Primary cache reference: [Netlify caching overview](https://docs.netlify.com/build/caching/caching-overview/).
