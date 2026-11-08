# HaloDesk v0.9.8 — Safe OAuth callback diagnostics

## What is known

The deployed v0.9.7 Facebook button was anonymously tested on `https://halodesk-ai.com/owner/login` and reached Facebook's sign-in page. The operator then reported returning to `/connect/facebook?error=unavailable` after signing in. This establishes that the flow reached HaloDesk's callback; it does not establish that the token exchange, identity verification, account lookup/creation or session creation succeeded.

Previously, all unexpected callback errors became the same message without a useful server diagnostic. The exact live cause is still unknown. This update adds evidence to identify that cause; it does not claim to have fixed an unobserved credential, provider or database failure.

## Changes

- Unexpected Facebook/Google callback failures receive a random support reference. The error screen shows the reference, which is also included in one server log entry prefixed `[HaloDesk OAuth]`.
- The server log includes only the provider, reference, failure stage, an allowlisted application error code, allowlisted PostgreSQL SQLSTATE, and numeric provider error/subcode/HTTP status where available. A Facebook identity rejection can identify the failed check and a bounded token-type label.
- Raw error objects/messages/stacks, request URLs, authorization codes, tokens, cookies, secrets, account names, emails, provider user IDs and database connection strings are not logged by this diagnostic.
- The existing checks for public origin, state, host-only browser cookie, token app/subject/type/expiry, Google PKCE/nonce/signature, account linking and tenant access remain in place.
- `diagnose:facebook -- --check-db` now checks schema metadata through the v0.9.5 OAuth foundation, including nullable owner email/password and the newer flow columns. It never reads account/customer rows, runs migrations, or calls Meta.

## Deploy and capture one failure

1. Copy the update into the existing project folder containing `package.json`; preserve your local `.env.local`. Publish to your existing Netlify project with `npm run build`. There is no new v0.9.8 database migration.
2. Open `https://halodesk-ai.com/owner/login` in a fresh browser window and complete Facebook authorization using your app-role account while Meta remains unpublished.
3. If an error appears, note the displayed **Reference**.
4. In Netlify, open the project's **Cloud compute → Functions**, then the Next.js server function's logs. Filter for `[HaloDesk OAuth]` or the displayed reference. Share only the matching diagnostic line, not a callback URL containing an authorization code or an unrelated raw log dump.

Netlify's documentation for function logs: https://docs.netlify.com/build/functions/logs/

### Interpret the failure stage

| Stage | What failed |
|---|---|
| `state` | Looking up or consuming the browser-bound OAuth transaction |
| `token_exchange` | Exchanging the Facebook authorization code with Meta |
| `identity` | Verifying the Facebook token or retrieving its matching profile |
| `account` | Looking up, linking or creating the HaloDesk owner account |
| `page_access` | Storing authorized Page access |
| `session` | Creating the HaloDesk owner session |
| `google_verification` | Google token exchange or signed identity verification |

For database diagnostics, `42P01` indicates a missing relation, `42703` a missing column, and `23502` a NOT NULL violation. Provider codes are reported without the potentially sensitive raw provider error message; use the exact code and stage to investigate the live failure.

## Optional production schema check

To check the production schema before another sign-in attempt, temporarily use this **Netlify build command**:

```bash
npm run diagnose:facebook -- --check-db && npm run build
```

Running the command in a Windows project folder checks that folder's local environment instead. The production result must come from the Netlify deploy log.

The command prints only status/schema metadata. A missing table, column, or required nullable owner field stops the diagnostic build and identifies what is missing. Follow the existing migration instructions for the reported older version. No migration is applied automatically. After resolving the deployment issue, the usual build command is `npm run build`.

## Validation and limits

Validation passed: 40 security tests, 239 integration/UI tests, TypeScript and a Next.js production build. New tests exercise provider rejection, account database failure, matching public references, sanitization of raw errors and unexpected diagnostic values, and detection of a missing schema column against real ephemeral PostgreSQL metadata. Provider responses remain controlled fixtures.

The actual production callback cause and a complete live sign-in are still pending the next production diagnostic. This update does not change the AI model, business data, approved landing design, or OAuth permission requirements.
