# HaloDesk launch-readiness review

Prepared 22 November 2026. This is a developer’s walkthrough using the perspective of a first-time, nontechnical business owner. It is not a study with real customers.

The update improves setup and usage controls. Public and paid launch are not signed off. The useful next milestone is an isolated staging test followed by a small closed beta.

## Customer tasks and findings

| Customer task | Finding | Result in this update |
| --- | --- | --- |
| “What do I do after signing in?” | Today showed activity without a clear setup action. | A next-step card and an optional setup guide link information, testing, connections and usage. |
| “Which business type and time zone should I use?” | Setup silently defaulted to retail and asked for a technical time-zone identifier. | Business type requires an explicit choice. The time zone is detected and selected from locations, with other supported zones available. |
| “What is Business Brain for?” | The purpose was explained in several places but the next action was easy to lose. | Today and page-specific Guide text point to the relevant Brain section. The empty source view no longer offers removal before anything has been imported. |
| “Does Publish put my business live on Facebook?” | Knowledge approval and channel activation are separate actions. | The Guide explains that approved information becomes available to enabled channels. Channels explains that connecting alone does not enable replies. |
| “Do I have to set up bookings?” | A non-booking business could interpret calendar setup as mandatory. | The setup guide explicitly marks bookings as optional and links to the existing combined booking review. |
| “A scan failed; what should I do?” | Initial status-load failure left disabled controls and a server-configuration message. | A plain-language failure state offers retry and points to document/photo import. The stored website is restored when loading succeeds. |
| “Can I control API usage?” | The old 150/day chat check was hard-coded and some workspace AI tasks were outside it. | Settings now has daily/monthly limits and all workspace provider calls share one enforced budget. |
| “What happens when the limit is reached?” | Owners could not see remaining requests or reset times. | The usage view warns from 80%, shows reset times, explains zero/pause, and keeps counters when limits change. Today points to usage settings when requests are paused. |
| “Where are customers asking for a person?” | Channel help text implied one inbox for everything. | The wording points AI conversations to AI Chats and requests for a person to Live Chat. Existing routing is regression-tested while capped. |
| “Can I use this on my phone?” | Important settings were under the More menu and needed a real layout check. | The first-time guide, More → Settings and the usage modal were checked at a 390px viewport. Real iOS/Android testing remains outstanding. |

## What still needs to be completed

### Before a public Facebook launch

**Meta access approval remains a gate.** The current app’s Published state is not a substitute for business verification and approval of the required advanced permissions. Complete verification for the actual legal operator, App Review and any additional Meta requirements shown for the integration. Do not advertise external Page onboarding as ready until a normal, non-role customer can authorize and exchange messages successfully.

**Prove the hosted delivery path.** This review did not access production Neon or Netlify credentials. Confirm the webhook, Page subscription, queue dispatch, background worker, scheduler and send acknowledgement on the actual hosted installation. A queued incoming message or a Connected badge alone does not prove a customer received the reply.

### Before calling conversations reliable

Use at least one service business and one retail business, with both English and Filipino questions:

- Ask about an unusual product color, an unavailable item and a product with no photo. Confirm that the exact item and photo match.
- Ask for service samples. Confirm actual photo attachments arrive, rather than relying only on the internal “accepted” status.
- Complete a booking, try an unavailable time and retry the same confirmation. Check the saved appointment, not only the answer text.
- Request a person with an agent available, no agent available and an agent signing out. Verify alerts and the staff reply across pages.
- Edit published information and confirm that new answers stop using the previous information.

Automated fixtures cover these paths, but real Meta delivery and real model answers were not tested during this update.

### Before a paid launch

**Align price, allowance and costs.** Billing is currently disabled. The code retains the earlier plan allowances: Free 30, Growth 1,200 and Scale 5,000 conversations. The newer $19/$49 proposals have not been turned into active checkout plans.

The inherited 150-request daily safeguard and the new 4,650 monthly ceiling must be reconciled with any plan promising 5,000 AI conversations. One conversation can require several provider calls, and owner AI tasks now share the workspace request cap. Validate actual tokens, models, tool turns, image analysis, crawl/transfer and hosting costs before selecting commercial ceilings.

Provide a plan-selection and checkout path, payment success/failure handling, cancellation and quota-reset rules before accepting subscriptions. Do not present request caps as exact dollar budgets or advertise unlimited AI usage.

### Account recovery and operational readiness

The current owner password endpoint changes an existing password; the administrator can reset an owner account. A customer-facing forgotten-password recovery flow is not present. Before opening password accounts broadly, implement secure self-service recovery or clearly offer a tested support-assisted process. Check Google sign-in independently of Facebook.

Confirm production backup/restore, error monitoring, private-key handling and AI-provider spending controls. These are hosting/account checks, not settings this package can verify. The new owner limits reduce workspace requests; they do not replace a provider-wide money budget or abuse controls.

## A practical closed-beta sequence

1. Install the migration and package in staging.
2. Run the owner walkthrough and the real-message acceptance checks.
3. Invite a small set of designated testers and record where they need help. Measure actual answer latency and correctness.
4. Use those results to finalize onboarding copy, service setup and quotas.
5. Complete the appropriate Meta/public-launch approvals and billing work before inviting ordinary customers.

Keep the approved landing hero and animations as they are while validating the product. This update changes the owner experience and API safeguards.
