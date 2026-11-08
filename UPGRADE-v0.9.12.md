# HaloDesk v0.9.12 — Canonical website scan fix

## Verified failure

The submitted URL was `https://www.jocollection.com/`. Live HTTP checks on 9 November 2026 showed:

| Requested URL | Response |
| --- | --- |
| `https://www.jocollection.com/` | 301 to `https://jocollection.com/` |
| `https://www.jocollection.com/robots.txt` | 301 to `https://jocollection.com/robots.txt` |
| `https://jocollection.com/` | 200, HTML |
| `https://jocollection.com/robots.txt` | 200, robots rules |

The crawler already recognized www/apex hosts as the same business website, but the robots checker rejected every change of origin. It therefore rejected this legitimate canonical redirect before reading the homepage. The sync converted that error into the generic “The website could not be read…” message.

Using the captured live responses, the original v0.9.11 scanner reproduced the exact failure: unavailable, zero products, and zero discovered links. The corrected scanner read the canonical homepage, extracted **12 homepage product records**, and discovered **16 links**. Those are homepage extraction results, not a claim that the whole store has been completely synchronized.

## Corrected behavior

- Robots requests can follow the same host or its www/apex alias. HTTP can upgrade to HTTPS. An HTTPS-to-HTTP downgrade is rejected, including a downgrade after an earlier upgrade in the redirect chain.
- Other domains and arbitrary subdomains remain blocked. Every destination is validated and its DNS is rechecked/pinned before connecting. Existing private-address restrictions, redirect limits, and explicit robots exclusions remain enforced.
- Both website sync and public website import use the corrected shared robots reader. The product-photo fetcher also keeps using the same robots enforcement.
- Read failures now identify safe categories such as DNS resolution, HTTPS certificate, connection, timeout, response size/type, blocked robots, or out-of-scope redirects. Unknown failures still fail safely.
- Failed pages include a support reference. The matching sanitized runtime entry starts with `[HaloDesk website scan]` and records stage, code, attempt, and reference. It does not log source bodies, access tokens, cookies, raw error messages, or customer URLs.

## Deploy and retry

1. Copy **all contents** of `HaloDesk-v0.9.12` into the existing project folder containing `package.json`, including the new `lib/website-errors.ts`. Preserve your own `.env.local`.
2. Deploy to the existing Netlify project using `npm run build`.
3. There is **no new database migration or environment variable** for v0.9.12. The v0.9.11 migration remains required if it has not already been applied.
4. In **Business Brain → Sync Business Data**, click **Sync now** to start a fresh run. The saved `https://www.jocollection.com/` source is supported after this fix. You may also save the site's canonical URL, `https://jocollection.com/`, to avoid its initial www redirect.
5. Review and publish the captured data when the run awaits review. Previously approved sources retain their existing automatic publication rules.

If another failure occurs, retrieve the Netlify runtime log matching the displayed reference. A real HTTP block, certificate error, private-address restriction, or network outage is not bypassed by this update.

## Validation

Passed: **40 security tests and 351 integration/UI tests (391 total)**, TypeScript, and the Next.js production build.

Coverage includes redirects in both www/apex directions, HTTP-to-HTTPS upgrade, downgrade rejection across multiple hops, unrelated domains/subdomains, private DNS on a redirected alias, bounded loops, missing robots files, explicit exclusions, safe failure diagnostics, and full sync/review/publication after a canonical redirect. The remaining catalog/color, OAuth, ownership, and conversation tests also passed.

The live redirect responses were captured and replayed through both old and new scanner code. Production Netlify deployment and a complete hosted retry remain to be observed. No production data or credentials were changed here.
