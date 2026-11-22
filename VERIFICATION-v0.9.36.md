# Verification for v0.9.36

## Scope

Baseline: HaloDesk v0.9.35, stored source version 62. Verified against the prepared v0.9.36 package in an isolated workspace. Production was not changed.

## Automated checks

- 40 security/regression checks passed.
- 455 integration and UI checks passed across 32 test files.
- Production build and its TypeScript check passed.
- Additional focused checks passed for AI usage and source-load recovery after the final small UI refinements.
- Messenger and business-sync background functions were bundled as CommonJS targeting Node 22 and smoke-loaded successfully under the Node 24.22.3 test runtime. The jose dependency stays a native dynamic import.
- Next.js was patched from 16.4.3 to 16.4.5. The production-dependency npm audit reported zero known advisories at the time of this review. This is not a penetration-test claim.

Budget checks exercise real PostgreSQL-compatible SQL in PGlite, rather than only mocking the allow/deny function. They cover concurrent reservations, month totals, tenant isolation, zero limits, unchanged counters after limit/profile/time-zone edits, migration reruns, owner authorization, same-origin checks, stale revisions, maximum caps and the existing conversation allowance.

The channel regression verifies that a capped workspace sends a clear pause notice without a model call and still processes a request to speak to a person. The Brain replacement regression checks that stored AI limits and usage survive replacement.

## Browser walkthrough

Using an isolated synthetic database and a local preview:

- Created a trial workspace through the business setup form and reached Business Brain → Add sources.
- Opened the usage modal on desktop, saved zero, confirmed the pause warning and preserved count, then restored the previous limit.
- Checked the first-time Today guide, More → Settings navigation and usage dialog at a 390px frame viewport.
- Checked that optional appointment setup and usage actions point to the correct settings sections.

The QA copy used a synthetic owner/database adapter. A same-origin frame was allowed only in that disposable QA copy to check narrow layouts. The release retains its original owner/dashboard anti-framing headers. No QA adapter, authentication override, preview harness, demo data or local environment file is included in the release.

## Not verified here

- Production environment values, database state, worker scheduling, real Meta authorization or message delivery.
- Real AI-provider latency, answer quality, token costs or billing amounts.
- Real iOS/Android browser and keyboard behavior.
- Paid checkout and external customer signup readiness.

## Security references

- Maintainer security advisories: https://github.com/vercel/next.js/security/advisories
- Maintainer releases: https://github.com/vercel/next.js/releases
- Meta business-verification requirements: https://developers.facebook.com/documentation/development/release/business-verification
