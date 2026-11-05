# HaloDesk v0.6 — Facebook OAuth, owner login, and Page import

The approved v12.6 landing design, pixel/scan animation, brain paths, and original artwork are retained. Facebook URLs now enter a connection flow before extraction.

## What is implemented

- **Facebook first:** pasting a Facebook link shows **Connect Facebook Page** and an upload alternative. No Facebook website crawling or AI analysis occurs before authorization.
- **Owner sign-in:** **Continue with Facebook** signs in with a server-verified, app-scoped Facebook user ID. A new user gets a HaloDesk owner account. HaloDesk never asks for, receives, or stores the person's Facebook password.
- **Account linking:** existing email/password accounts remain supported. A matching Facebook email never merges accounts automatically. Sign in to the existing HaloDesk owner first, then use **Facebook sign-in & Pages** to link the identity. An identity already linked to another owner is rejected. Existing forced password setup remains enforced.
- **Authorized Pages:** after consent, the owner selects from Pages returned for their authorization. A pasted URL is only a hint; it is not proof of Page access. Page authorization does not grant membership in an existing HaloDesk tenant.
- **Real source analysis:** the backend reads available profile fields and up to 20 recent Page-authored text posts through the Graph API. Fields unavailable to the app are left unknown with warnings. Dated promotions must be verified. Image-only menus still need file/photo upload.
- **Private review and chatbot:** extraction is stored as an owner-bound, expiring preview. The owner corrects and approves facts before trying the existing grounded chatbot preview. Another owner cannot use that preview cookie.
- **Business setup:** after private approval, return to Facebook owner setup to create a workspace, or use the reviewed preview in an existing assigned business's AI Setup Copilot. New workspaces have no services and unverified hours, receive Free usage limits, and stage the draft in Smart Import for a second publishing approval. Workspace retries are idempotent. No checkout is activated.
- **Connection controls:** owners can reconnect/choose Pages or disconnect Page access. Disconnect clears locally stored provider tokens and private Facebook previews, while preserving owner sign-in and published business records. A signed Meta deauthorization callback invalidates owner sessions and clears provider access; duplicate callbacks cannot revoke a later reconnect.
- **Early interaction:** a website submission during script loading is queued until both interaction scripts are ready, then submitted once.

Use the complete Next.js app for OAuth. The included `MOTION-PREVIEW-v0.5.2.html` is a visual-only animation reference and has no OAuth backend.

## Before enabling it

The source and controlled-provider tests are complete. Real Meta authorization was **not** exercised: no live Meta app credentials, approved Page permissions, or remote development database were supplied. The package intentionally remains disabled until you configure those yourself. This is not a claim of Meta approval or production readiness.

### 1. Use a development database

Keep your existing `.env.local` and database backup. Install dependencies in this extracted folder:

```powershell
npm ci
```

On a development database already upgraded through v0.5, review and apply **`db/migrate-v0.6.sql`**. It adds identity, OAuth-state, token, Page-grant, and webhook-receipt tables plus three preview columns. It allows `owner_users.email` and `password_hash` to be null for OAuth-only accounts; existing values and memberships are preserved. It does not reset business rows, passwords, appointments, or services.

This migration has been tested in embedded PostgreSQL only. No remote or production migration was run. Do not rerun the initial sample schema on an existing database. Earlier installations need the existing migration order in `README.md` before v0.6.

### 2. Configure your own Meta app

Use the Meta app/use case appropriate for Facebook owner sign-in and Page access. Choose a currently supported Graph API version from its dashboard. Do not copy the deliberately fake API version used in tests.

Required runtime values are server-side:

| Setting | Purpose |
| --- | --- |
| `HALODESK_FACEBOOK_ENABLED=true` | Enables the new integration after setup. |
| `META_FACEBOOK_APP_ID` | Your app's numeric ID. |
| `META_FACEBOOK_APP_SECRET` | Your app secret; keep private. |
| `META_FACEBOOK_GRAPH_VERSION` | A supported version from Meta, formatted `v<major>.0`. |
| `META_TOKEN_ENCRYPTION_KEY` | An independent, stable 32-byte random key encoded as 64 hex characters. |
| `HALODESK_BASE_URL` | Your canonical origin, without a path/query/fragment. HTTPS is required in production. |
| `DATABASE_URL` | Your development database containing the v0.6 migration. |
| `ADMIN_SESSION_SECRET` | Preserve your existing valid session secret (at least 32 characters). |

Generate the **new encryption key locally**, then put it only into your private `.env.local`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Do not send that output, your app secret, database URL, API key, access tokens, or session secret in chat/screenshots. Do not use `NEXT_PUBLIC_` for them. Keep one stable Meta app ID for this installation; migrating between Meta apps requires a separate identity-mapping review. Do not rotate the encryption key casually: existing stored tokens cannot be decrypted after a key change, and owners would have to reconnect.

### 3. Match the OAuth configuration

Register this exact callback URI for the origin you configured:

```text
<HALODESK_BASE_URL>/api/auth/facebook/callback
```

For `HALODESK_BASE_URL=http://localhost:3000`, the callback is:

```text
http://localhost:3000/api/auth/facebook/callback
```

Only loopback HTTP is permitted outside production. Confirm what your selected Meta app/login product permits for local testing; use a correctly registered HTTPS development origin when required. In production, use your actual HTTPS domain. The browser and backend must use that canonical origin, including the port.

For Facebook Login for Business configurations, these optional settings let you keep separate consent scopes:

- **`META_FACEBOOK_LOGIN_CONFIG_ID`**: identity-only owner login/linking (`public_profile`, and optional `email`).
- **`META_FACEBOOK_CONFIG_ID`**: Page connection (`public_profile`, optional `email`, `pages_show_list`, `pages_read_engagement`).

Select **User access tokens**, not system-user tokens, for this human owner sign-in flow. The backend verifies the token's app ID, USER type, subject, validity, and expiry against Meta, then checks that `/me` returns that same subject.

When configuration IDs are blank, the integration sends explicit scopes for the corresponding flow. Confirm support for that mode in your chosen Meta app product. If your product requires configuration IDs, supply the correct IDs. Do not use a Page-access configuration as the identity-only configuration while telling users it requests only sign-in.

The implementation requests neither publishing nor Messenger-history access. For ordinary customers beyond your own app-role test accounts, check the applicable Meta App Review, Advanced Access, business verification, permitted-use, privacy, and data-deletion requirements in your app dashboard. Approval and field availability cannot be guaranteed by this code. Complete the existing privacy-policy template and your contact/data-deletion instructions before a public rollout; those legal/operational details are not finalized in this package.

Configure Meta's deauthorization callback to:

```text
<HALODESK_BASE_URL>/api/auth/facebook/deauthorize
```

This endpoint verifies Meta's HMAC signed request. It still processes revocations while new Facebook sign-ins are disabled, provided the app secret and database remain configured. It is a deauthorization endpoint, not an account/data-deletion confirmation endpoint. Published business records are retained; finish your account-deletion process and instructions before App Review/public launch.

### 4. Configure AI and diagnose locally

`OPENAI_API_KEY` and an available configured model are required for **Page analysis**, not for Facebook identity sign-in itself. Facebook Page previews are authenticated owner imports. The separate `HALODESK_PUBLIC_PREVIEW_ENABLED` setting still controls anonymous website/file previews.

```powershell
npm run diagnose:facebook
npm run diagnose:facebook -- --check-db
```

The first command reports names/statuses only, makes no network call, and hides credential values. The optional schema lookup is read-only; it runs no migration. Settings present does not prove that app credentials, permissions, Meta approval, or provider access are valid.

Restart the old development server after editing `.env.local`:

```powershell
npm run dev -- --port 3000
```

Or double-click **START-HALODESK.cmd**. The terminal should show **halodesk-ai@0.6.0**. Preserve the private env file when extracting a new version and use Ctrl+F5 after restart.

## End-to-end acceptance checklist on your own test Page

1. Open `/owner/login`, choose **Continue with Facebook**, authorize identity, and verify that the same Facebook account returns to the same HaloDesk owner.
2. For an existing password account with a matching email, verify that sign-in refuses automatic linking; sign in with the existing method, then link from **Facebook sign-in & Pages**.
3. Paste a Facebook Page link on the landing page and choose **Connect Facebook Page**. Authorize your Page and select it in the owner portal.
4. Consent to AI analysis, inspect the actual profile/post source text, correct missing/outdated facts, and approve the private preview. Try the chatbot; unknown prices and availability must stay unknown.
5. Continue owner setup, create a workspace with the reviewed name/timezone or choose an assigned business, then separately approve the staged Smart Import before publishing. Confirm schedules, prices, currencies, and staff data before accepting bookings.
6. Test canceled consent, denied Page permission, an expired token, reconnect, logout, local Page disconnect, and a real Meta deauthorization event.
7. Complete provider approval, real-browser OAuth testing, final privacy/data-deletion arrangements, deployment review, and operational limits before launch. No production deployment or billing activation was done for you.

## Verification in this update

- **108 checks pass**: 40 security/source checks plus 68 behavior/integration tests.
- Real embedded PostgreSQL exercises the staged migrations, owner linking, unique identities, Page-token storage, owner-bound preview authorization, workspace/membership creation, Free entitlements, idempotent retries, and revocation.
- Controlled Meta responses exercise code exchange, token verification, denied permission, tampering/wrong-browser/expired/reused state, token audience/type/subject/expiry, and fixed-origin pagination. AI output is controlled in tests only; production contains no fake-extraction fallback.
- TypeScript and the Next.js production build pass. The approved motion CSS, calibrated brain routes, and original artwork remain unchanged. The landing component only adds the early-submit guard.
- Browser QA covers the built landing page, OAuth-first prompt, rendered connection screen, actual owner-login component, and an isolated Page-panel fixture on desktop and a 390-pixel iframe. Next.js hooks/navigation context are adapted in that QA fixture; it does not prove a live Meta login. The managed full Next.js browser launcher could not spawn its child process in this environment. No QA context adapters, provider fixtures, or temporary preview server files are included in this ZIP.

No production data, remote database, public deployment, email delivery, or billing was changed.
