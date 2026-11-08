# HaloDesk v0.9.9 — Facebook token expiry normalization

## Observed failure

The supplied production diagnostic reported `stage: identity`, `code: FACEBOOK_IDENTITY_INVALID`, `identityCheck: expiry`, and `tokenType: USER`. The metadata validity, app, token type and user-ID format checks had passed. The callback stopped at expiry validation before the profile lookup and account creation. The diagnostic did not include raw timestamps, so the exact live expiry representation is not established by that log alone.

The source incorrectly required `expires_at` to be a JavaScript number greater than the current time. This rejects zero expiry sentinels and numeric-string timestamps. It also used the raw value in `Math.min()`, which could turn a zero sentinel into an authorization date in 1970.

## Corrected behavior

- The token must be reported as **literally `is_valid: true`** by Meta, belong to the configured app, have type **USER**, and have a valid subject matching `/me`.
- Canonical numeric-string Unix seconds and integer Unix seconds are normalized before comparison.
- Zero and unreported expiry metadata are handled as having no reported date, rather than as epoch 1970.
- Reported finite token and data-access deadlines are both enforced. Expired/imminent deadlines, malformed values, booleans, negative numbers, non-finite numbers, milliseconds and out-of-range timestamps remain rejected.
- Stored authorizations use the earliest reported deadline and a **60-day local reauthorization cap**. An unreported expiry never creates an unlimited HaloDesk session or a promise of permanent Meta access. Meta can revoke access sooner.
- The existing state/browser cookie, public-origin, account-linking and tenant checks remain intact. SYSTEM_USER, PAGE and APP tokens do not become owner login credentials.
- If expiry validation still rejects a response, the existing sanitized diagnostic now includes an allowlisted `expiryReason`, such as `token_expired`, `data_access_expired` or `token_malformed`.

The zero/unreported-date behavior was checked against Meta's archived PHP SDK source: its metadata caster leaves zero unchanged, and its expiration validator compares a timestamp only when it was converted to a DateTime. This is evidence for the representation rule, not proof of this installation's exact live timestamp value.

Primary reference: [Meta PHP SDK AccessTokenMetadata](https://github.com/facebookarchive/php-graph-sdk/blob/5.x/src/Facebook/Authentication/AccessTokenMetadata.php).

## Deploy and verify

1. Copy this update into the existing project folder containing `package.json`; preserve your local `.env.local`.
2. Publish the updated source to the existing Netlify project. Build command: `npm run build`. Existing production credentials and Configuration IDs stay in place.
3. There is **no new database migration** in v0.9.9. The existing migrations through v0.9.5 are still the required foundation. The v0.9.8 read-only schema diagnostic remains available if a later account/database error is reported.
4. Open a fresh `https://halodesk-ai.com/owner/login` page and start a new Facebook login. The previous failed callback's state was already consumed and is not reusable.
5. Complete authorization and verify the return to HaloDesk owner setup or dashboard. If an error remains, retrieve the `[HaloDesk OAuth]` runtime log matching the new displayed reference.

## Validation

Passed: **40 security tests, 273 integration/UI tests (313 total), TypeScript and the Next.js production build**.

New cases cover complete callback/account creation with zero-expiry USER metadata, bounded encrypted Page-token storage, numeric-string timestamps and data-access precedence. They also verify rejection of invalid validity flags, non-USER tokens, genuinely expired deadlines and malformed representations. Provider responses use controlled fixtures; database behavior uses real ephemeral PostgreSQL.

The corrected source has not yet been verified through a real production Facebook authorization. Deployment and the final account/dashboard return remain to be observed. No AI model, landing design, business knowledge or pricing behavior changes in this update.
