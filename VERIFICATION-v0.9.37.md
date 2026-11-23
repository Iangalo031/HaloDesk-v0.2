# HaloDesk v0.9.37 verification

Verified locally on 23 November 2026. Baseline: the stored v0.9.36 release source. No production deployment, database mutation, real Google credential creation or Meta setting change was performed.

| Check | Result |
| --- | --- |
| Security suite, `npm run test:security` | 40 passed |
| Full integration/component suite, `npm run test:integration` | 472 passed across 34 files |
| Total automated tests | 512 passed, zero failures |
| Production build, `npm run build` | Passed, including TypeScript and static page generation |
| Dependency versions | Unchanged from v0.9.36; Next.js remains 16.4.5 |
| Landing page, global styles and channel worker compared with v0.9.36 | Unchanged |

## Google-specific evidence

The integration suite exercises actual JWT verification against a local signed RSA token/JWKS fixture, with isolated PGlite databases and mocked Google HTTP transport. It covers PKCE and nonce binding, one-use/expired state, wrong issuer/audience/signature/expiry/authorized party, cancellation, cross-origin requests, disabled owners, changed/revoked sessions, signup invitations, public-signup gating, explicit linking, revoked-identity relinking and simultaneous first sign-ins. Matching email alone never grants another account's access.

Component checks cover Google-first ordering, existing password/Facebook forms, missing setup, explicit-link fallback, duplicate submission prevention, browser-return reset and safe public error references. The configuration CLI is exercised with synthetic credentials and checked for secret redaction. Safe diagnostics tests verify only allowlisted provider error codes are logged, never arbitrary messages, authorization codes, tokens or credential values.

## Limits of this verification

The user's current Google values are placeholders. A live Google consent, token exchange and account/session round trip on the intended Netlify hostname has **not** been tested and cannot be confirmed by local mocks. Google Cloud audience, test-user membership, callback registration and actual Netlify credentials still need to be configured and checked in the selected test environment.

Browser visual QA was not performed for this release; the current session had no browser-control capability available. Component/DOM checks are not a substitute for a desktop/mobile browser check. The login layout changes are confined to a new CSS module. Public signup stays off unless separately enabled in hosting settings, and Google login does not authorize Messenger.

The launch and channel-delivery checks from **LAUNCH-READINESS-v0.9.36.md** remain open. Passing this build and these tests does not mean the service has been published or is ready for unrestricted public enrollment.
