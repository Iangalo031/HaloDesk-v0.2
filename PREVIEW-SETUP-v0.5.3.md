# HaloDesk v0.5.3 — live preview setup and Facebook errors

## Bakit lumabas ang “Live preview is not configured yet”?

The old message combined three different checks: `HALODESK_PUBLIC_PREVIEW_ENABLED` was not `true`, or `OPENAI_API_KEY` or `DATABASE_URL` was missing. The ZIP deliberately includes no credentials and keeps public AI usage disabled in `.env.example`. The animation and page layout can work even while the backend is unconfigured.

This release separates disabled analysis from incomplete server setup, and also checks the existing session secret before database writes. It does **not** enable external AI usage or configure your PC automatically.

## Check your local setup

From this extracted project's folder:

```powershell
npm ci
npm run diagnose:preview
```

The command loads the same development env-file order as `next dev`, lists setting names and whether they are set, and never prints API keys, database connection strings, passwords, or the session secret. An incomplete setup exits with code 1 intentionally. By default it makes no database or AI request and changes no files.

Open your private **`.env.local`** in the project root, beside `package.json`. Preserve an existing valid file; do not replace it with the blank example. For a development test, it needs:

```dotenv
HALODESK_PUBLIC_PREVIEW_ENABLED=true
DATABASE_URL=<your actual DEVELOPMENT Neon connection string>
OPENAI_API_KEY=<your actual OpenAI API key>
ADMIN_SESSION_SECRET=<your existing random secret, at least 32 characters>
```

Replace all placeholders locally. Do not paste credentials into ChatGPT, screenshots, frontend code, or variables prefixed with `NEXT_PUBLIC_`. Keep the existing model settings and use models your configured account can access. Other owner/admin settings from `.env.example` still apply to portal access.

To check just the presence of the preview database tables:

```powershell
npm run diagnose:preview -- --check-db
```

That optional check connects using your selected database and runs a read-only `SELECT` for `rate_limits` and `preview_sessions`. It does not read business records, run migrations, or create tables. Credentials present in the environment do not by themselves prove provider access, database connectivity, schema compatibility, or a valid AI key.

If you have an existing **v0.4.2 development database**, review and apply `db/migrate-v0.5.sql` there if it has not been applied. For an empty disposable database, follow the schema order in `README.md`. Do not reset your existing database or run the initial sample schema against production. This patch adds no migration and ran none for you.

After editing `.env.local`, stop the old server with **Ctrl+C** and run **START-HALODESK.cmd**. Open `http://localhost:3000` and hard-refresh with **Ctrl+F5**. The terminal should show **halodesk-ai@0.5.3**.

## Why the Facebook Page still cannot be extracted directly

This package has **no authorized Meta Page connector**. Enabling the live-preview flag or adding an AI key does not create that connection. Facebook URLs, short links, and redirect targets remain blocked by the importer.

The corrected error now explains this separate requirement **before** attempting any database access, AI request, or website fetch. It offers **Upload screenshots or files**, which opens the existing importer. Upload your own Page screenshots, menu, price list, or business document; consent, AI analysis, and owner review are still required. No guessed Facebook business information is created.

Test a normal publicly accessible business website after completing server setup. For the submitted Facebook Page, use the upload route until an authorized, permitted Meta integration is implemented.

## Included changes and verification

- Distinct `PREVIEW_DISABLED`, `PREVIEW_NOT_CONFIGURED`, and `FACEBOOK_CONNECTION_REQUIRED` errors.
- An actual upload action for unsupported websites/Facebook; a clearly labeled fictional example action for unavailable live analysis.
- A local read-only diagnostic command with an optional schema lookup.
- **87 tests pass**, including disabled/incomplete setup, Facebook rejection before provider calls, origin/consent/size/URL checks, redacted diagnostic output, and both UI fallback actions. The full existing extraction/review workflow is still tested with embedded PostgreSQL and controlled external responses.
- TypeScript and the Next.js production build pass. Browser inspection used the production-built homepage and real UI scripts with a QA-only replay of the actual route's Facebook rejection; that replay is outside the shipped project. No live Meta, AI, or remote database call was made for this fix.
- All approved motion files, landing CSS/markup, artwork, database SQL, and tenant/auth/booking logic remain unchanged from v0.5.2. The offline **MOTION-PREVIEW-v0.5.2.html** is still included for visual inspection only.

No production-data change, deployment, migration, or billing activation occurred.
