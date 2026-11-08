# HaloDesk v0.9.10 — Public privacy and data-deletion pages

## What this update does

The supplied Meta Publish screen explicitly lists a missing **Privacy policy URL**. Its **Manage everything on your Page** row is still collapsed, so the remaining use-case requirements have not been established from that screenshot.

This release replaces the development-template privacy page with a notice grounded in HaloDesk's current data flows. It adds public email-based data-deletion instructions, navigation between the two pages, and a Data deletion link in the existing landing footer.

The user approved **christiandiomangay@gmail.com** as the public contact for support, privacy, and deletion requests. That address is intentionally public in `lib/public-legal.ts` and on both pages. The notice is dated **8 November 2026**.

The notice covers owner sign-in, authorized Page imports, connected business channels, customer conversations and appointments, OpenAI processing, website/file previews, optional stock alerts, service providers, and retention. It distinguishes preview expiry, alert cancellation, channel disconnection, and requests to delete retained information.

## Deploy

1. Copy the contents of `HaloDesk-v0.9.10` into the existing project folder containing `package.json`. Preserve your own `.env.local`; this archive contains no deployment credentials.
2. Deploy that source to the existing Netlify site with `npm run build`. Existing production environment variables remain in place. There is no new migration or environment variable in this release.
3. After deployment succeeds, open both pages in a private browser window without signing in:
   - `https://halodesk-ai.com/privacy`
   - `https://halodesk-ai.com/data-deletion`
4. Verify that the privacy title, HaloDesk name, and approved contact address are visible, and that the email links open a new message to the correct address. Confirm that the mailbox receives requests.

## Enter the Meta app fields

In the existing HaloDesk Meta app, choose **Go to app settings** on the Publish screen (or **App settings → Basic**):

| Field | Value |
| --- | --- |
| Privacy policy URL | `https://halodesk-ai.com/privacy` |
| User data deletion — type | **Data deletion instructions URL** |
| User data deletion — URL | `https://halodesk-ai.com/data-deletion` |

Click **Save Changes**. Then return to **Publish** and expand **Manage everything on your Page**. Review the requirements actually displayed there before proceeding with publication or review. This source update does not submit an App Review or change Meta's publication/access status.

The data-deletion page is an instructions page, not an API callback. Keep `/api/auth/facebook/deauthorize` configured only for its existing deauthorization purpose. It is not a complete user-data deletion endpoint.

## Handling data requests

Requests arrive at the approved email address and require manual handling. Verify the requester, locate the relevant account/workspace/personal records, confirm the scope and expected completion time, carry out the appropriate deletion, and reply with the outcome. Never ask for passwords, access tokens, or one-time codes. Do not delete unrelated shared workspace data based solely on an unverified email.

Disconnecting a channel removes its token and routing/delivery records; Facebook deauthorization additionally invalidates affected sessions and removes associated Facebook connection records. These actions leave account/workspace records, published knowledge, and retained business conversation transcripts in place. The public notice states this rather than claiming automatic account deletion.

No general transcript-retention schedule, automatic account-deletion worker, or fixed deletion-response deadline is introduced. Preview and alert expiry behavior is described separately from actual record deletion. Existing preview maintenance configuration remains relevant.

## Validation

Passed: **40 security tests and 273 integration/UI tests (313 total)**, TypeScript, and the Next.js production build. Both legal pages returned **HTTP 200** from the production server without a sign-in cookie or redirect. Their page titles, update dates, contact email/mailto subject, active navigation, cross-links, and landing-footer links were checked. Both routes are statically prerendered and do not need a database connection.

A source comparison verified that the landing component changes only by the new footer link; OAuth/authentication files and dependencies are unchanged. These checks were local. Public-domain availability remains to be verified after deployment; the email mailbox was not accessed or tested by this update.
