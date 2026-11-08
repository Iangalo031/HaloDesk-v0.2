> **Current v0.9.9: Facebook token expiry normalization.** See UPGRADE-v0.9.9.md. The production diagnostic identified the expiry branch for a USER token. The source rejected zero sentinels and numeric-string timestamps; the fix normalizes them, enforces finite token/data-access deadlines and caps local stored authorization at 60 days. Metadata validity now requires the literal boolean true. Expiry failures retain a sanitized reason code. Validation passed: 40 security tests, 273 integration/UI tests, TypeScript and production build. The exact original timestamp value was not logged; the corrected live callback is still pending deployment verification. No new migration, model change or landing redesign.

> **v0.9.8: safe OAuth callback diagnostics.** Unexpected failures receive a support reference and a sanitized stage/code diagnostic; the schema checker reads metadata through v0.9.5. Validation passed: 40 security tests, 239 integration/UI tests, TypeScript and the Next.js production build.

> **v0.9.7: Netlify OAuth public-origin handling.** See UPGRADE-v0.9.7.md. Google/Facebook initiation checks the configured browser Origin rather than the adapter's rewritten request URL; callbacks retain the fixed provider redirect and browser/state/token verification. Validation passed: 40 security tests, 231 integration/UI tests, TypeScript and the Next.js production build.

> **v0.9.6: visible social sign-in on the landing page.** See UPGRADE-v0.9.6.md. Navigation Sign in, Google/Facebook logo buttons, and account-oriented Start free actions now expose the v0.9.5 OAuth flow directly. OAuth forms are no longer blocked while preview scripts initialize. Validation: TypeScript, 40 security tests, 224 integration/UI tests, and Next.js production build. Actual Google/Meta credentials and native-channel delivery are still pending deployment testing. No extra database migration or model change is introduced in v0.9.6.

> **Current v0.9.5: OAuth and business channels.** Start with [UPGRADE-v0.9.5.md](UPGRADE-v0.9.5.md). This release adds public Google enrollment, a single trial workspace per owner, and owner-authorized Messenger/Instagram/WhatsApp connections. It shares the existing grounded AI engine, knowledge, quotas and inbox; it does not change the configured model.
>
> Validation on the release source: TypeScript, 40 security tests, 221 integration/UI tests, Next.js production build and standalone channel-worker bundling. Provider responses and AI are mocked in automated tests, with real ephemeral PostgreSQL queries/migrations. No live Google/Meta credentials, production database migration, deployment or native-channel delivery has been verified in this environment. The setup guide contains the required live acceptance test.
>
> The reports below are historical.

> Current changes and validation: [RELIABILITY-v0.8.3.md](RELIABILITY-v0.8.3.md). The report below is historical.

# HaloDesk development report — 5 November 2026

## Scope and inspection

Inspected the uploaded v0.4.2 Next.js source, route handlers, database schema/migrations, auth helpers, import/learning/booking code, owner/admin screens, marketing scripts/assets, widgets and existing tests before connecting the real preview. No remote database was read or changed. No deployment, live email or billing activation occurred.

The original already contained real tenant authentication, bookings, staff schedules, inbox takeover, mail hooks, owner Smart Import and future-message learning. Its public URL/file/chat controls were simulations. There were no included live credentials or lockfile.

## Important findings corrected

| Finding | Implemented change |
|---|---|
| Pasted URLs selected a fictional scenario and animated a simulated extraction | Real server HTML extraction and AI structuring; errors never become fake business data |
| Public files showed filename/local-text previews only | Real parsers/vision import with permission acknowledgement and editable review |
| Clear owner imports could auto-publish | Every import stages a draft and requires explicit owner approval |
| Multiple tabs could approve an outdated draft | Import and public review revision checks |
| Import catalog changes and job status could be committed separately | Job result and knowledge writes share the publication transaction |
| Missing currency could become an assumed PHP price | Nullable extracted currency; unknown currency stays informational; catalog editor preserves currency |
| New businesses received an invented free consultation and default hours | Empty catalog; new placeholder hours remain unverified until explicitly saved/imported |
| Models could write unsupported factual claims in ordinary replies | AI selects known fact IDs or booking next steps; server renders facts and actual slots |
| A weak textual “yes/book” regex could authorize a booking | Customer presses a server-signed, tenant/session-bound, expiring confirmation; replay is idempotent |
| Calendar week count used the next month’s first day | Correct full month grid, including leap years and year boundaries |
| No owner AI summary integration | Scoped real transcript summaries, bounded inputs and cache by latest message ID |
| No configured plan/trial enforcement | PostgreSQL quota reservation function and owner/admin access UI; existing limits preserved until assignment |
| Deleting a membership with import history could fail its foreign key | Revocation deactivates membership; reassigning restores access without deleting history |
| File parsers inflated ZIP containers without checking expansion | Entry-count, expanded-size and compression-ratio checks before Office parsing |
| Slow/unsafe website reads | DNS pinning, unsafe URL/redirect rejection, robots restrictions, request deadline, overall crawl budget |
| Cross-origin/body/memory protections were uneven | Same-origin mutation checks, streamed byte limits and bounded JSON across mutation endpoints |
| Anonymous previews lacked lifecycle and durable budgets | Hashed HttpOnly capability cookie, one-hour expiry, per-source/global/database limits, bounded cleanup |

## Verification

- Existing automated security/source regression suite: **40 tests pass**.
- Behavior/integration tests: **30 tests pass** using an isolated embedded PostgreSQL engine with real SQL migrations and exclusion constraints. External HTTP, DNS and AI responses are controlled fixtures in these tests; the production code has no test-mode fake-data fallback.
- Parsers exercised with real TXT/CSV/XLSX/DOCX/PDF inputs; fake/unsupported file signatures and a ZIP expansion attack rejected.
- Tenant checks exercised using real signed owner tokens and membership SQL; wrong-business access denied. Existing password hashing tests pass.
- Import staging, correction/revision, explicit publishing, FAQ approval, staff schedules, grounded chat, duplicate booking prevention, actual slot exclusion, rescheduling, cancellation, takeover, summaries, learning review and quota expiry/caps exercised.
- `npm run typecheck`: passes.
- `npm run build`: passes with Next.js 16.4.3.
- Marketing JavaScript syntax checks: pass.
- Approved marketing stylesheet and all three approved artwork files: unchanged from the supplied ZIP. Hero structure/layout retained; functional status/disclosure text and review UI added.
- Runtime dependency audit: **0 reported vulnerabilities** at the time of this check. The vulnerable nested ExcelJS UUID package is pinned to its patched compatible CommonJS version and XLSX extraction is tested.

## Verification limits and remaining production work

1. **Live services:** no supplied development Neon/OpenAI credentials, authorized Meta app, or email provider configuration. Run the included workflow against a disposable Neon branch and an actual chosen AI model. Verify model/tool/schema compatibility, network behavior, runtime duration, quotas and provider failure handling.
2. **Desktop/mobile browser QA:** the managed launcher appended `--host ... --strictPort` to `next dev`, which Next.js rejects. No alternate browser server or deployment was used. Responsive CSS is retained and the new editor wraps, but rendered behavior at desktop, tablet and phone sizes remains unverified. Check extraction/review, keyboard focus, drawer scrolling, owner pages, booking review and messages on those devices.
3. **Hosting ingress:** configure a trusted proxy setting and ingress/WAF request controls, serverless runtime/upload limits, provider spending limits and monitoring. Rate-limit keys deliberately use a shared source if there is no trusted proxy header. A source can still submit a different URL across allowed requests; this is not domain-ownership verification.
4. **Privacy/operations:** replace the clearly labeled policy template; decide retention/deletion for actual chats, appointments, imports, learned candidates and summaries; verify notices/vendor terms, backups/restore, monitoring and an incident process. Expired preview access stops immediately; physical cleanup needs new imports or the protected hourly maintenance task.
5. **Learning:** source matches and scores are heuristic. Default mode requires owner approval; the old experimental automatic gate remains server-disabled unless `HALODESK_LEARNING_AUTO_APPROVE=true`. Do not enable it without evaluation. Source contradictions, newly edited FAQs and revocations require operational review. No retroactive Messenger scanning or model fine-tuning exists.
6. **Summaries:** these are AI-generated and must be checked against the transcript. They use bounded recent messages and are not an independent record of completed bookings. The appointments table is authoritative.
7. **Access lifecycle:** existing accounts are admin-provisioned. No self-service signup, email verification/password recovery workflow, payment processor, paid subscription webhook handling, automated business-domain verification or authorized Meta connector is implemented. Existing staff entries are scheduling records, not independent staff login roles.
8. **Concurrency:** SQL exclusion constraints and quota locking are exercised locally. Multi-instance load tests, concurrent staff time-off changes and failure-injection tests across real network outages remain launch checks. A lost network response after a committed booking can require a staff check before retrying; signed confirmation replay checks its persisted result.

The supplied source is a substantial working development upgrade. It should not be described as production-certified until the live, browser and operational checks above are completed. Production data, deployment and billing still require the owner’s approval.

## v0.5.1 visual follow-up

The first-load motion now initializes from the React layout lifecycle, renders independent per-element blueprint traces, waits for hidden tabs to become visible, and cleans up interrupted reveals. An SVG neuron layer sends one light upward along the existing brain's points. Original artwork and backend behavior remain unchanged. See MOTION-UPDATE-v0.5.1.md for the focused desktop/mobile browser checks and their limits. Verification is now 40 security/source tests + 38 behavior tests = 78 passing tests, plus TypeScript and production build checks.
