# HaloDesk v0.8.4 — useful conversation and availability alerts

## What changed

The shared conversation instructions now favor a consistent business-assistant voice, concise relevant options, clear partial answers, and one useful follow-up. Both pasted-website preview and live business chat use these instructions. The model is unchanged: existing OPENAI_PREVIEW_MODEL / OPENAI_MODEL settings remain in control, with the existing gpt-4.1-mini fallback. A prompt is guidance, not proof of improved live quality.

Live business chat can offer an optional availability-alert form for a known product and requested variant. It distinguishes explicitly sold-out items from uncertain stock and unrelated products. A tool call only displays a form. The customer separately enters an email and checks consent; only successful database insertion confirms registration. The email field is not passed into the model by this form.

Owners have a new Stock alerts workspace tab. They must confirm that the exact item/variant is available before sending a one-time email. Consent expires after 30 days. Cancellation, tenant isolation, duplicate-send protection and conservative handling of uncertain email results are included. Requests are NOT reservations, priority access, or guarantees of future stock. The public website-paste preview cannot collect subscriptions or send alerts on behalf of scanned businesses.

## Upgrade from v0.8.3.1

1. Back up the project/database. Copy ALL contents of this version folder into the existing project root containing package.json. Replace files; do not nest this folder inside the repo. Keep your own secret environment values. Retired preview module stubs are intentionally included to avoid the previous copy-over TypeScript failure.
2. Apply db/migrate-v0.8.4.sql to a development database first, after existing migrations. Once verified, apply it to the production database in the Neon SQL editor. It creates the opt-in request table and a per-business setting defaulting to false. No existing business is enabled automatically.
3. For email alerts, configure RESEND_API_KEY, NOTIFY_FROM_EMAIL (an authorized sender at your mail provider), and a public HTTPS HALODESK_BASE_URL. Keep ADMIN_SESSION_SECRET stable. Existing environment values for website preview and login remain unchanged. Do not put secrets in NEXT_PUBLIC_ variables.
4. Run npm install, npm test, and npm run build, then commit/push for your normal Netlify deployment. No deployment or production migration was performed in this update.
5. In an authenticated business owner workspace, open Stock alerts and Enable alerts. The screen explains missing configuration/migration. Existing businesses without the migration can continue chatting with alerts disabled.
6. Test the actual business chat at /b/YOUR-SLUG using a real product in approved knowledge. Ask about an unavailable product/variant, consent in the form with an address you control, and check the request in the owner workspace. Confirm availability and send ONE test alert. Check your provider log and inbox. This is a test email you initiate; the assistant did not send one.

## Example behavior

When source information explicitly lists a product out of stock, the intended response is: “Wala pang stock ng martilyong ito ayon sa available na impormasyon. Gusto mo bang makatanggap ng isang email kapag kinumpirma ng staff na available na? Puwede mong gamitin ang form.”

When stock is unknown, it should say availability is not confirmed, not call it sold out. It should not offer a hammer alert for a makeup salon. A website snapshot is not live inventory. After consent, the form confirms that a request is saved, not that a notification has been sent.

## Boundaries and operating notes

- This release uses staff-confirmed availability. It does not synchronize inventory, watch ecommerce stock automatically, send SMS/Messenger alerts, or run a background restock monitor.
- Provider acceptance is shown as submitted, not delivered. A timeout, server error or uncertain result blocks automatic retry. Check provider logs before further action. A process interruption can leave a sending request requiring operator investigation.
- Requests use a stable provider idempotency key. Known provider rejection can be retried explicitly after correcting configuration; no retry loop runs in the background.
- Email addresses are supplied by customers; there is no mailbox-ownership verification or double opt-in email in this release. Do not treat them as verified identities or marketing consent. Owner access is limited to their business. The owner inbox shows the latest 200 requests.
- Thirty-day expiry stops sending; it does not automatically erase stored request records. Cancellation stops a pending request. Data deletion/retention operations still need the business operator's process. Review your published privacy policy before activating the feature.
- Cancellation is an explicit POST after a confirmation button. Opening the cancellation link alone does not cancel a request, so email scanners cannot silently cancel it.
- Known contact names are not automatically asserted to be owners. No stock, legal status, opening date, popularity ranking or scheduling availability is invented to sound more confident.

## Validation

See evaluation/STATUS.json for exact automated counts and release status. Tests exercise real ephemeral PostgreSQL-compatible storage, consent and signed offers, tenant/session binding, cancellation/renewal, concurrent sends, unknown delivery, expiry, chat tool routing and customer/owner components. AI and email transports are mocked in automated tests.

The evaluation set now contains 16 cases including concise price answers, uncertain stock, unsupported preview alerts and useful recommendations. The optional real-model evaluation can be run with npm run eval:conversations -- --live --compare --limit=16 after supplying an API key. It consumes API usage. No live model evaluation or real email delivery test was performed here; there is no measured quality percentage.
