# HaloDesk v0.9.5 · OAuth and business channels

This is an update to v0.9.4. The HaloDesk name, approved landing design, website/file review, Sync Business Data, model selection, owner inbox and password login remain available.

## What works in this release

- **Continue with Google** supports Gmail and Google Workspace identities. **Continue with Facebook** supports Facebook identities. Existing emails never silently merge accounts: sign in to the original account before linking another provider.
- Public enrollment is an explicit installation setting. A new owner creates one **14-day trial workspace with 30 AI conversations total**. A conversation is the existing business/session allowance, not a single message. The existing shared daily AI cap of 150 requests and request limits still apply. Deleting a workspace does not reset that owner's trial grant. Multiple accounts remain separate identities; this is a cost-controlled trial, not identity-proof anti-abuse enforcement.
- **Owner workspace → Channels** connects authorized Facebook Pages for Messenger, linked professional Instagram accounts, and WhatsApp Business accounts through Meta Embedded Signup.
- Signed inbound messages are stored before acknowledgement. The authenticated background worker uses the **same grounded AI engine and configured model** as the web chatbot. Webhook retries are deduplicated. Incoming messages and staff takeover share the owner inbox. Staff replies to a connected conversation are queued to its actual channel.
- New/reconnected accounts start with AI replies **off**. Add business knowledge, test the chatbot, acknowledge review, then enable each channel. No public Facebook Page scraping is installed.
- Channel replies currently support **text and verified links**. The customer must initiate the conversation, and replies are restricted to the 24-hour window. Incoming attachments are recorded for staff review, without fetching their URLs or inventing image understanding. Web booking-confirmation and availability-alert consent forms are unavailable through these text transports; normal web-chat functionality is preserved.
- `Accepted by Meta` means the API acknowledged a message. It does not assert delivery/read. Rejected messages and unconfirmed acknowledgements are visible in Channels and the inbox. An uncertain send is not blindly retried.

## 1. Database migration

Use a development Neon branch first. After all earlier migrations through `db/migrate-v0.9.4.sql`, run **`db/migrate-v0.9.5.sql`**. The new tables/columns are required even if channel messaging is initially disabled, because OAuth and shared inbox routes reference them. The migration preserves existing business records and can be rerun.

Use the normal root project folder that contains `package.json`. Build command: `npm run build`. Next.js publish directory: `.next`. Keep Netlify's functions directory `netlify/functions` and Next.js integration enabled.

## 2. Google and Facebook owner login

Set the following **server-side** variables for the target deployment. Keep `.env.local`, tokens, app secrets and encryption keys out of Git and out of `NEXT_PUBLIC_` values.

```dotenv
HALODESK_BASE_URL=https://YOUR-HALODESK-DOMAIN
NEXT_PUBLIC_APP_URL=https://YOUR-HALODESK-DOMAIN
HALODESK_PUBLIC_SIGNUP_ENABLED=true
HALODESK_GOOGLE_ENABLED=true
GOOGLE_CLIENT_ID=YOUR-WEB-CLIENT-ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=YOUR-GOOGLE-CLIENT-SECRET
HALODESK_FACEBOOK_ENABLED=true
META_FACEBOOK_APP_ID=YOUR-META-APP-ID
META_FACEBOOK_APP_SECRET=YOUR-META-APP-SECRET
META_FACEBOOK_GRAPH_VERSION=YOUR-SUPPORTED-GRAPH-VERSION
META_TOKEN_ENCRYPTION_KEY=YOUR-STABLE-64-HEX-CHARACTER-KEY
```

Keep the existing `DATABASE_URL`, `ADMIN_SESSION_SECRET` (at least 32 characters), `OPENAI_API_KEY`, and `OPENAI_MODEL`. Do not change model simply to enable OAuth. Set `META_FACEBOOK_GRAPH_VERSION` to a version supported by your app, such as the exact `v<major>.0` shown in its dashboard; the example above is a placeholder, not a usable value. Generate the independent encryption key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and keep it stable for existing connections.

In Google Cloud, create an OAuth **Web application** client and configure the consent screen for basic identity scopes `openid email profile`. Add this exact redirect URI:

`https://YOUR-HALODESK-DOMAIN/api/auth/google/callback`

Use the matching HTTPS origin as the authorized JavaScript origin where requested. While Google's consent configuration is in Testing, add your test accounts. This integration does **not** request access to a user's Gmail inbox or send email as that user.

In your Meta app, configure Facebook Login / Login for Business, the HaloDesk domain, privacy/deletion information and this exact redirect URI:

`https://YOUR-HALODESK-DOMAIN/api/auth/facebook/callback`

Identity-only login and Page/channel access are separate. If your app uses configurations, put identity-only configuration in `META_FACEBOOK_LOGIN_CONFIG_ID` and Page-import configuration in `META_FACEBOOK_CONFIG_ID`. The current identity/Page flow verifies **USER** tokens. Do not substitute a system-user WhatsApp configuration for these sign-in configurations.

The deployment must serve an operator-completed privacy notice and the Meta-required data deletion configuration. The included development privacy template describes implementation data flows and still needs your business/operator details. Existing Meta deauthorization/data-deletion callbacks remove connected Meta credentials and invalidate owner sessions; business transcripts are retained for authorized business owners, as the current notice describes.

For local identity development, use a separate OAuth client/Meta app and `http://localhost:3000` where that provider allows it. Meta messaging webhooks and Embedded Signup need a reachable HTTPS deployment; use your own staging origin and development database. Never point a staging deployment at the production origin/database.

## 3. Messenger and Instagram

Set:

```dotenv
HALODESK_CHANNELS_ENABLED=true
META_WEBHOOK_VERIFY_TOKEN=YOUR-INDEPENDENT-RANDOM-SECRET-AT-LEAST-32-CHARS
REMINDER_CRON_SECRET=YOUR-INTERNAL-WORKER-SECRET-AT-LEAST-32-CHARS
# Optional, if your Meta app requires a Login for Business configuration for channel consent:
META_FACEBOOK_CHANNEL_CONFIG_ID=YOUR-CHANNEL-USER-TOKEN-CONFIGURATION-ID
```

Generate the webhook secret and worker secret separately, for example with `crypto.randomBytes(32).toString('hex')`. The verify token is entered in Meta's webhook setup; it is not your Meta app secret. Keep the encryption key from step 2.

Configure the shared Meta webhook callback:

`https://YOUR-HALODESK-DOMAIN/api/webhooks/meta`

Use the exact `META_WEBHOOK_VERIFY_TOKEN` as its verification token. Enable the **Page** and **Instagram** objects and their `messages` subscriptions for the features you use. Configure `messaging_postbacks` as appropriate; this release answers text-message events. The connection step subscribes the selected Page with `messages,messaging_postbacks`; app-level webhook configuration is still required in Meta.

Permissions requested by the explicit authorization button:

| Connection | Permissions |
| --- | --- |
| Messenger | `public_profile`, `email`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `pages_messaging` |
| Instagram through Facebook Login | `public_profile`, `email`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `instagram_basic`, `instagram_manage_messages` |

A custom channel configuration must grant the required scopes and selected assets; the app verifies the returned scope list before offering connection. Reauthorize after changing configuration or permissions.

Instagram uses **API with Facebook Login** in this release. Convert the account to professional (Business/Creator), link it to an authorized Facebook Page, and allow connected tools to access messages. In Channels, authorize Instagram, choose its linked Page, then connect. HaloDesk verifies the actual linked Instagram account ID server-side. Personal Instagram accounts and standalone Instagram Login are not supported by this route.

In development mode, use accounts with the required Meta app and business roles. External owners/customers require the appropriate Live/Advanced Access, App Review and business verification from Meta. OAuth code cannot bypass those provider decisions. Page Public Content Access is not required for the owner-authorized channel flow and is not installed here.

## 4. WhatsApp Business Embedded Signup

In the same Meta app, configure WhatsApp Business Platform / Cloud API and a supported **Embedded Signup** Login for Business configuration. Add your HTTPS domain to the allowed JavaScript SDK domains and enable Login with the JavaScript SDK. Set:

```dotenv
META_WHATSAPP_CONFIG_ID=YOUR-WHATSAPP-EMBEDDED-SIGNUP-CONFIGURATION-ID
```

The launch uses the configuration-driven flow with `response_type: code`, `override_default_response_type: true`, and `extras: {setup:{}}`. It does not request retired v2/v3 session versions. Meta sends the authorization code separately from the `WA_EMBEDDED_SIGNUP` account/phone event. Both are required. The server binds completion to the same signed-in owner, workspace and one-time browser transaction. It checks the app audience, WhatsApp scopes, account and verified phone before storing a token.

The WhatsApp authorization requires `whatsapp_business_management` and `whatsapp_business_messaging`, plus any business/asset sharing permissions required by your approved Embedded Signup configuration. Complete Meta's Tech Provider / Embedded Signup access requirements for onboarding other businesses. Add the **WhatsApp Business Account** webhook object's `messages` field to the shared callback. The server subscribes your app to the selected account after verifying phone ownership.

In HaloDesk, click **Prepare WhatsApp connection**, then **Continue with Meta**. Choose the business account and verify/select a phone number. A flow ending without a selected verified phone is incomplete, and HaloDesk asks you to finish phone setup in WhatsApp Manager. For a newly verified Cloud API number that needs registration, explicitly select the registration option and enter its six-digit PIN before opening Meta. Already registered numbers can leave this off. Existing WhatsApp Business app / coexistence flows are not re-registered by HaloDesk. Complete any phone/display-name/billing requirements Meta reports before expecting delivery; the test message below verifies actual send/receive access.

This connects a WhatsApp **business messaging channel**. WhatsApp is not used as a HaloDesk account sign-in provider.

## 5. Deploy and run the acceptance test

1. Deploy the updated source after migration and environment configuration. Verify the Google and Facebook buttons appear at `/owner/login`.
2. Sign in using a new Google test user, or your Facebook test user. A public-enrollment owner without a business is sent to setup. Create the trial business; opening setup again reuses that workspace.
3. Open **Business Brain**. Add a website/file import or enter accurate business details, then review/publish. Existing Sync Business Data remains available with its own flag.
4. Open the **Test chatbot** link. Ask for a known price, contact details, an unknown item, and a follow-up in Tagalog. Check that the same reviewed knowledge is used. Optional website/file previews still require their own preview flags and retain existing budgets.
5. Open **Channels**, authorize a channel and choose the account you own. Confirm it shows **AI replies are off**. Acknowledge the review checkbox and enable the desired channel.
6. From an allowed **customer/tester account**, send a text message to the Page, Instagram account or WhatsApp number. The incoming text should appear in the owner inbox. Confirm a single AI reply appears in the native customer channel. **Accepted by Meta** confirms API acknowledgement, not read/delivery receipts.
7. Take over from the inbox and send a staff reply. Confirm the native customer account receives it. Send another customer message: AI should remain paused until you return the conversation to AI.
8. Pause the channel. A new message should still reach the owner inbox without an AI call. Disconnect: the stored token and routing are removed. If you want to remove app authorization itself, use the provider's business integration settings too.
9. Try another owner account: it must not list or connect private assets from the first owner. Requesting an already connected external account for another workspace must fail until disconnected from its current workspace.

`channel-messages` is the authenticated Netlify background worker. `channel-schedule` checks queued work every minute on published deployments. Immediate webhooks dispatch the worker too. Verify both functions exist in Netlify after deployment; scheduled jobs do not run automatically in Deploy Previews. Keep `HALODESK_BASE_URL` equal to that deployment's actual origin. This initial queue has a single lease, processes ordered text messages in bounded batches, and is intended for the early pilot; measure traffic/latency before increasing scale.

If Next.js runs locally without Netlify Functions, do not expect automatic social replies from the scheduler. A development harness can call the worker in a protected process; the automated integration tests exercise that path. Use staging Netlify to test the complete real-provider flow.

## Diagnostics and verification limits

```sh
npm run diagnose:channels
npm run diagnose:channels -- --check-db
npm run typecheck
npm test
npm run build
```

Diagnostics print readiness and schema presence without secret values or changing the database. Automated tests use a real ephemeral PostgreSQL engine and mocked provider/AI responses. They exercise trial quotas, ownership, encrypted tokens, OAuth state replay, WhatsApp asset checks, raw webhook signatures, duplicate deliveries, all three send payloads, takeover, failure states and private channel transcripts. Passing them does not verify your credentials, Meta/Google approval, live number registration, deployment configuration, or native channel delivery. Run the acceptance test after supplying your own provider settings.

Reference documentation:

- [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
- [Meta Messenger reference](https://www.postman.com/meta/messenger-platform-api/overview)
- [Meta Instagram reference](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)
- [Meta WhatsApp Embedded Signup](https://www.postman.com/meta/whatsapp-business-platform/documentation/du6gzjv/embedded-signup)
- [Meta Cloud API](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api)
- [Netlify background functions](https://docs.netlify.com/build/functions/background-functions/)
