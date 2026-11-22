# Upgrade to HaloDesk v0.9.36

This package was prepared without changing production data, deploying code or changing the Meta app’s publication state. Baseline: the stored v0.9.35 source.

## Upgrade order

1. Review the changes in a separate development or staging installation and retain a database backup.
2. For an existing v0.9.35 database, apply only `db/migrate-v0.9.36.sql`. Earlier installations must first apply their missing migrations in the README’s order. Do not rerun `schema.sql` against an existing database.
3. Install the lockfile dependencies with `npm ci`. Next.js is patched from 16.4.3 to 16.4.5.
4. Run `npm test` and `npm run build`. The production build includes TypeScript checking.
5. Check both Netlify background workers and their scheduler configuration. The corresponding app and worker code must be updated together for all calls to use the new budget.
6. Run the staging acceptance checks below before authorizing a production release.

No new environment variable is required for usage limits. Existing database, AI, session and worker settings must already be configured.

## Database changes

The additive, repeatable migration creates `business_ai_limits` and `halodesk_reserve_ai_request(uuid)`. It does not clear existing usage, plans, conversation allowances, bookings, messages, knowledge or trials.

An atomic per-business lock reserves each provider call across all updated server and worker instances. Denied requests do not increment usage. Owner edits use revision checks so stale browser tabs cannot overwrite newer limits. Limits are checked again on the server; browser controls are not the enforcement boundary.

Default and maximum safeguards remain 150 requests per day, with an additional monthly ceiling of 4,650. Owners can lower these limits, including zero, and can raise them only within those ceilings. Plan conversation limits are enforced separately.

Daily and calendar-month periods use UTC so changing a business’s time zone cannot reset usage. Reset times are displayed in the business time zone. Historical stored chat-request rows are retained. AI operations that were previously unmetered begin being counted with this release; earlier provider costs cannot be reconstructed from these counters.

Attempted provider calls remain counted when a provider call fails. Cached results and deterministic replies do not consume a new provider request. Existing preview, rate, image-transfer and trial safeguards remain in force.

## Required staging checks

- Open Today, Settings → AI usage & limits and the setup guide at desktop and phone widths.
- Set a small daily cap, issue calls from different features, and verify the next provider call stops. Repeat with a monthly cap and with a zero cap.
- Check that requesting a human and replying as staff still work while the AI cap is reached.
- Change limits from two open tabs; the stale edit should be rejected with a reload action.
- Replace business information and verify that request counts, limits, plan allowance and trial dates remain unchanged.
- Confirm booking details, working hours and actual staff availability, then test a real confirmed booking and a duplicate-slot rejection.
- Test one real Messenger inbound message, photo reply, human handoff and an agent reply. Review the channel worker logs and delivery status.
- Review request usage against provider billing; request counts are not a dollar-spend meter.

## Rollback

The migration is additive and can remain while restoring the previous code package. Previous code does not enforce the new unified limits, so keep testing traffic controlled during rollback. Do not delete usage records or the limits table to reset a workspace.

## Files to read next

- `LAUNCH-READINESS-v0.9.36.md` — remaining public-launch gates and the customer walkthrough.
- `VERIFICATION-v0.9.36.md` — checks performed and their limits.
