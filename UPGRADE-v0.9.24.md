# HaloDesk 0.9.24 — landing alignment fix

The private-preview section in 0.9.23 inherited the full-width page shell without an inner content container. Its heading and button consequently touched the left edge on wide screens. The final CTA label also inherited a flex layout that prevented its text from centering.

## Changes

- Shared centered content containers, capped at 1,200 px, with responsive side gutters of 20–64 px.
- The product demo, Business Brain overview, benefits, private-preview section and final CTA use the same content width. The FAQ keeps a readable 790 px cap inside the same gutters.
- The private-preview copy and privacy note share a responsive two-column grid that stacks on phones.
- The final CTA label, heading and button align centrally.
- The privacy-note mark uses the existing HaloDesk vector symbol for consistent rendering.

The approved hero markup, hero stylesheet, raster assets, complete brain walkthrough and scroll behavior are retained. No model, API, business-data, OAuth or database changes. No new dependency, environment variable or migration.

## Use the update

Replace the project source with this version, keeping your own environment configuration. Install the locked dependencies if needed with `npm ci`, then run `npm run build` before deploying through your existing Netlify flow. This delivery has not been deployed to production.

The accompanying `HaloDesk-v0.9.24-Aligned-Landing-Preview.html` previews the complete landing locally. It embeds the existing images, CSS and interaction scripts. Live website extraction and authentication require the deployed application.

See [VERIFICATION-v0.9.24.md](VERIFICATION-v0.9.24.md) for checks and limits.
