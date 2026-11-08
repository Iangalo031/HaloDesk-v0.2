# HaloDesk v0.9.7 — OAuth public-origin fix for Netlify

## Problem and behavior

An anonymous browser test of the existing production deployment reached `https://halodesk-ai.com/owner/login`, where Google and Facebook were enabled. Clicking Facebook still returned `Use the configured HaloDesk domain.` before reaching Meta. Requests from the old Netlify hostname also failed the origin check.

The OAuth routes compared the adapter's `Request.url` origin with `HALODESK_BASE_URL`, even though the shared request security code already supports proxies whose internal URL differs from the public browser origin. This could reject a legitimate login and also break its callback.

Google and Facebook initiation now require the browser's exact configured `Origin`, together with the existing same-origin request checks. Requests from another hostname, a missing Origin, or cross-site browser submissions stay rejected. Wrong-domain initiation responses include the canonical sign-in URL.

Callbacks use the fixed configured redirect URI and their existing browser binding and single-use state. Google additionally verifies PKCE, nonce, issuer, audience and the token signature. Facebook verifies the USER token's app, subject and expiry. The code does not trust arbitrary forwarded-host headers or permit wildcard origins. The host-only flow cookies are still required; Google completion also requires a canonical-origin POST and the initiating owner session for account linking.

## Install and configure

1. Replace the project source with this update in the folder containing `package.json`. Preserve your local `.env.local`. There is no v0.9.7 database migration; the earlier migrations through v0.9.5 remain required.
2. Keep these Netlify production values consistent:

   ```env
   HALODESK_BASE_URL=https://halodesk-ai.com
   NEXT_PUBLIC_APP_URL=https://halodesk-ai.com
   ```

   In Netlify's Value field, enter only the URL, without a variable assignment or quotation marks. Keep your existing OAuth credentials and configuration IDs.
3. Meta App settings → Basic:
   - App domains: `halodesk-ai.com` — hostname only.
   - Website Site URL: `https://halodesk-ai.com/`.
4. Meta Facebook Login for Business → Settings → Valid OAuth Redirect URIs:

   ```text
   https://halodesk-ai.com/api/auth/facebook/callback
   ```

   Save the configuration. The Google OAuth web client uses `https://halodesk-ai.com/api/auth/google/callback` as its authorized redirect URI.
5. Publish the updated source to your existing Netlify project. The usual build command is `npm run build`; the temporary `npm run diagnose:facebook && npm run build` also remains supported.
6. Start the test at `https://halodesk-ai.com/owner/login`, rather than opening an API route directly or starting on the old Netlify hostname. Click Facebook or Google and verify that you reach the intended provider. In an unpublished Meta app, use an account with the required app role.
7. Complete authorization and verify the return to HaloDesk owner setup/dashboard. Page import and Messenger/Instagram connections remain separate owner-authorized flows.

## Validation and limits

Seven new regression cases cover rewritten Google/Facebook initiation and callback URLs, canonical redirects, rejection of alias/cross-site/missing browser origins, and callback rejection without the original browser cookie. They run alongside the existing provider-token, state replay, nonce, PKCE, identity linking and tenant-isolation checks. Provider exchanges use controlled fixtures and a real ephemeral PostgreSQL database.

Validation passed: 40 security tests, 231 integration/UI tests, TypeScript and the Next.js production build.

This source update has not been deployed to the user's production Netlify project. A complete live Google/Facebook authorization, including real credentials, Meta access approval and return to the dashboard, must still be verified after deployment. No model, business knowledge, billing, channel permissions or landing-page artwork is changed.
