# HaloDesk v0.9.36 — review copy

Prepared on 22 November 2026. This update has not been published or applied to your production database.

## What to review

1. Open a business workspace and go to **Today**. The next action changes depending on whether information needs review or AI usage is paused.
2. Open **Settings → AI usage & limits**. Review today’s and this month’s requests, remaining allowance and reset times.
3. Try lowering a limit. You will see a warning if saving it will pause AI requests. Setting either limit to zero pauses new AI provider requests.
4. Open the **Guide** from different pages. Booking setup is optional; a business that only needs questions answered can start with its information and test chat.
5. Check **Business Brain → Add sources**. A temporary failure now offers a retry instead of instructions to change server configuration.

Limits cover workspace AI replies and tool follow-ups, file analysis, website service analysis, color analysis, summaries and staff-answer suggestions. Reading public pages, cached answers and human replies do not count as provider requests. Public previews keep their separate existing limits.

These controls count requests, not exact money spent. A single customer message can need more than one request. Existing plan conversation limits still apply. Editing, replacing or clearing business information does not restart usage or the trial.

## Before installing

Have the person managing the hosting review **UPGRADE-v0.9.36.md**. This update needs the new database migration before its matching code is deployed. It also includes the Next.js 16.4.5 security patch.

## Is this ready for a public launch?

This is a review candidate for closed testing. Read **LAUNCH-READINESS-v0.9.36.md** for the remaining checks. Public Facebook onboarding still needs Meta approval, and actual message delivery, answer quality, response speed and pricing need their final checks.
