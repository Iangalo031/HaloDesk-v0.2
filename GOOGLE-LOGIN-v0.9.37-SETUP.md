# HaloDesk Google login — setup guide

Prepared 23 November 2026. Review copy only; no deployment or production setting was changed.

May existing fields ka na sa Netlify, pero placeholders pa ang values. Kailangan ng totoong Google OAuth client bago gumana ang login. Hindi sapat na may laman lang ang fields.

## 1. Gumawa ng Google OAuth client

1. Open [Google Cloud Console](https://console.cloud.google.com/). Select the HaloDesk project, or create a dedicated project if none exists.
2. Open **Google Auth Platform → Branding**. If this is the first setup, choose **Get started**. Use **HaloDesk** as the app name and your real support/contact email. Complete the setup prompts.
3. For ordinary Gmail accounts, select **External** as the audience. Keep the OAuth app in **Testing** for this test. Under **Audience → Test users**, add the Google email addresses you will use for testing.
4. Under **Data Access**, use only basic sign-in permissions: **openid**, **email**, and **profile**. The console may display email/profile as `.../auth/userinfo.email` and `.../auth/userinfo.profile`. Gmail inbox access is unnecessary.
5. Under **Clients**, choose **Create client → Web application**. Suggested name: **HaloDesk Web Login**.
6. Add this exact **Authorized redirect URI**:

   ```text
   https://halodesk-ai.com/api/auth/google/callback
   ```

   The spelling, HTTPS scheme and hostname must match. Do not add a trailing slash. This server authorization-code flow does not need an Authorized JavaScript origin.
7. Create the client. Copy its **Client ID** and **Client secret** into your private hosting configuration. Store the secret securely when Google displays it. Do not put it in chat, screenshots, frontend variables, or source files.

If you already have a real Web application client, edit its redirect URI and use its current credentials instead of creating a duplicate.

## 2. Replace the Netlify placeholders

In the HaloDesk project's **Environment variables**, replace the placeholder values. Use the environment/context where you intend to test, with server/Functions access. These are server settings; never prefix the secret with `NEXT_PUBLIC_`.

| Variable | Value |
| --- | --- |
| `HALODESK_GOOGLE_ENABLED` | `true` |
| `GOOGLE_CLIENT_ID` | Actual Client ID from your Google Web application client |
| `GOOGLE_CLIENT_SECRET` | Actual secret from the same client |
| `HALODESK_BASE_URL` | `https://halodesk-ai.com` |
| `HALODESK_PUBLIC_SIGNUP_ENABLED` | `false` during this closed test |
| `HALODESK_OWNER_BETA_EMAILS` | Exact Google emails invited to create new HaloDesk accounts, separated by commas |

Keep the current `DATABASE_URL` and stable `ADMIN_SESSION_SECRET`. The session secret must have at least 32 characters. Google login does not require Meta credentials, the Gmail API, an SMTP password, an app password, or an OpenAI key.

There are two access lists during testing: Google consent test users and HaloDesk invited owners. Add a new tester to both. Existing HaloDesk accounts must explicitly link Google after signing in with their current method; a matching email never automatically merges accounts.

For an isolated staging hostname, register that hostname's callback in Google and use the same hostname for `HALODESK_BASE_URL` and the browser. Do not point a staging browser at a production callback or database by accident. This package has not changed the live environment. The matching code/settings must be installed in the selected test environment before testing; nothing has been published by preparing this ZIP.

## 3. Test the customer flow

1. Open `https://halodesk-ai.com/owner/login` in the matching test installation.
2. Choose **Continue with Google** and the invited account.
3. A genuinely new account goes to **Set up your business**. An existing linked owner goes to **My businesses**.
4. If HaloDesk says the email already has an account, use **Other sign-in options**, sign in using its current method, then open **Account settings → Link Google account**. Sign out and test Google again.
5. Test Cancel on Google's consent screen, browser Back, an uninvited account, and signing out. Google login grants access only to that owner's workspaces.

While credentials are missing, obvious placeholders are detected and the login page offers the existing owner login. A format check cannot prove that credentials are valid or that Google's consent configuration is correct; a real provider round trip is still required.

## If a test fails

| Result | Check |
| --- | --- |
| Google setup pending | Replace placeholders, enable Google sign-in and use the matching test deployment. |
| `redirect_uri_mismatch` | Register the exact callback shown above for the same client as the ID in Netlify. |
| Google access denied / tester restriction | Check **Audience → Test users** and the selected Google account. |
| HaloDesk invite-only message | Check `HALODESK_OWNER_BETA_EMAILS`; keep public signup off during testing. |
| Email already has an account | Sign in first, then explicitly link Google from Account settings. |
| Sign-in request expired | Start again from HaloDesk rather than reloading an old Google callback. |
| Generic failure with Reference | Check the matching redacted server log. Share only the reference and safe error code. |

## Private configuration check for the person managing the code

```bash
npm run diagnose:google
```

This prints setting statuses and the public callback, not secret values. By default it makes no Google or database request. It flags configuration shape, not provider validity. For an optional read-only schema check:

```bash
npm run diagnose:google -- --check-db
```

Use your existing private `.env.local` for local checks; Netlify runtime settings are separate. Do not commit a credentials file. For localhost development only, register `http://localhost:3000/api/auth/google/callback` and use the matching local base URL.

Google sign-in is independent of Facebook login. Connecting a Facebook Page and receiving/responding to Messenger chats still requires the appropriate Meta permissions and app status.

Official references checked on 23 November 2026: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [OAuth consent setup](https://developers.google.com/workspace/guides/configure-oauth-consent), and [Web server OAuth credentials](https://developers.google.com/identity/protocols/oauth2/web-server#creatingcred).
