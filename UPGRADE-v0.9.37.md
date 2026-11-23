# Upgrade to HaloDesk v0.9.37

Prepared from the stored v0.9.36 source. This is a local review package, not an installed release. Google Cloud, Netlify settings, production data and Meta publication state were not changed.

## Result

- Google sign-in comes first when correctly configured; existing Facebook/password methods remain under **Other sign-in options**.
- Obvious placeholder credentials no longer produce an active Google login option. Browser forms return a readable setup/fallback page; API clients keep an error response.
- New invited Google accounts go to `/owner/setup`; existing owners go to their dashboard. Public enrollment is not enabled by this update.
- Two simultaneous first sign-ins cannot create duplicate owners. Existing email matches require explicit account linking. An authenticated owner can relink their own revoked Google identity without giving another owner access.
- PKCE, nonce, signature, issuer, audience, expiry, one-use state, browser-cookie and initiating owner-session checks remain enforced. Logs include only allowlisted provider error codes and a diagnostic reference.
- The Google action prevents duplicate form submissions and resets when returning with the browser Back action.

## Installation prerequisites

1. Keep production unchanged while reviewing. Use an isolated development/staging installation and its own test database.
2. From a fully migrated v0.9.36 installation, **no new SQL migration** is required for this release. Older installations must first complete missing migrations in the README order, including Google identity/state tables from v0.7, onboarding tables from v0.9.5 and the usage-limit migration from v0.9.36. Never rerun `schema.sql` against an existing database.
3. Follow **GOOGLE-LOGIN-v0.9.37-SETUP.md** to create a real Google OAuth **Web application** client. Register the exact callback for the test hostname. Leave public signup disabled and invite only intended testers.
4. Install with `npm ci`; run `npm test` and `npm run build`.
5. Check configuration privately with `npm run diagnose:google`. This is not a provider round-trip test. Use `-- --check-db` only when you want a read-only schema check against the configured database.
6. Install the reviewed code and settings into the selected test environment, then complete a real Google consent/sign-in round trip. Do not approve a public launch based only on local test results.

No dependency upgrade is included in v0.9.37; Next.js remains at the patched v0.9.36 version, 16.4.5. Existing usage counters, limits, plan/trial allowances, business data and channel connections are retained. The approved landing hero and global layout styles are unchanged.

## Acceptance checks

Test a new invited account, an existing linked owner, an existing account that needs linking, a revoked identity relink, a canceled consent screen, browser Back, an uninvited account and signing out. Confirm a second owner cannot access the first owner's business. Verify that the Google consent asks only for basic identity and that no Google token appears in the owner session, browser bundle or logs.

The remaining public-launch checks in **LAUNCH-READINESS-v0.9.36.md** still apply. Google login does not grant Facebook Page or Messenger permissions.

## Rollback

Restore the v0.9.36 code package and its intended settings. v0.9.37 has no schema rollback. Do not clear identities, owner accounts or usage history. Keep the same session secret and database so rollback does not reset or transfer account access.
