# HaloDesk v0.7 | Google owner sign-in and private beta preview

Google provides identity for the HaloDesk owner account. A new Google owner needs an invitation and starts with zero business memberships. Owners with an existing account can sign in first, then use **Link Google account** in their dashboard. Password and Facebook sign-in are still available. Use the Facebook Pages connection to authorize Page access separately.

## Test on localhost

1. Use a development database. Apply `db/migrate-v0.7.sql` after `db/migrate-v0.6.sql`. For an empty database, follow the migration order in the README. Review the migration before applying it.
2. In Google Cloud Console, open **Google Auth Platform**. Set up **Branding** and **Audience** for testing. Under **Clients**, create a **Web application** OAuth client. Add this exact **Authorized redirect URI** for local development.

   ```text
   http://localhost:3000/api/auth/google/callback
   ```

3. Keep the existing `.env.local`. Add the following values and replace the placeholders. Keep `GOOGLE_CLIENT_SECRET`, `DATABASE_URL`, `ADMIN_SESSION_SECRET` and `OPENAI_API_KEY` on the server.

   ```dotenv
   HALODESK_BASE_URL=http://localhost:3000
   HALODESK_GOOGLE_ENABLED=true
   GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-web-client-secret
   HALODESK_OWNER_BETA_EMAILS=your-invited-owner@example.com
   HALODESK_OWNER_PREVIEW_ENABLED=true
   HALODESK_PUBLIC_PREVIEW_ENABLED=false
   ```

4. Run `npm ci` and `npm run dev`. Open `http://localhost:3000/owner/login`. Choose **Continue with Google** for an invited new owner. If that email already has a HaloDesk account, sign in using its existing method and link Google from the owner dashboard.
5. From the dashboard, use **Try a website with AI** or **Analyze business files**. Review the source and extracted facts before opening the chatbot. Use a second owner account to confirm the first owner's preview is private.

## Preview limits

The owner beta requires a signed-in account whose HaloDesk email appears in `HALODESK_OWNER_BETA_EMAILS`. Separate multiple emails with commas. The example demo is scripted and remains available to visitors.

| Beta operation | Per invited owner / UTC day | Across the installation / UTC day |
| --- | ---: | ---: |
| Website or file AI analysis attempts combined | 1 | 15 |
| Preview AI replies and summaries combined | 10 | 150 |

An attempt that reaches the AI step uses quota even if the provider fails. The limits are enforced before the AI request. These limits apply to the website/file beta, while Facebook Page import, existing workspace chat and dashboard tools use their existing controls. The counters limit request counts. Actual spend depends on the models, tokens, image inputs and infrastructure.

## Netlify after approval

Use a development or staging deploy with its own database for the first live provider test. Keep the anonymous flag off. Put the same flags and server credentials in the Netlify project's environment for that deploy context. If the project has per-scope settings, include **Functions**. Use the same HTTPS origin for `HALODESK_BASE_URL`, the origin the browser opens, and the base of the Google callback URI. For example, if the existing Netlify URL is accepted for your OAuth client, register `https://halodesk-ai.netlify.app/api/auth/google/callback`. When using the custom domain, register its exact callback and change `HALODESK_BASE_URL` to the same origin before testing it. Follow Google Auth Platform's domain requirements for publishing.

The migration is staged for development. Run the test suite and test the provider round trip on the intended origin before approving a production rollout.

### Guest website demo (v0.7.2)

To let visitors use **Try my AI** without an account while keeping file uploads for invited owners, use these runtime settings and deploy v0.7.2.

```dotenv
HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED=true
HALODESK_PUBLIC_PREVIEW_ENABLED=false
HALODESK_OWNER_PREVIEW_ENABLED=true
```

Guests review the extracted facts, then get up to five chatbot replies per preview. Guest analysis has a limit of two attempts per source per hour and 15 across the site per UTC day. Guest replies and summaries share a site-wide limit of 75 AI calls per UTC day. Set `HALODESK_TRUST_PROXY=netlify` only when Netlify is the trusted ingress that supplies the client IP header. Requests without a trusted client IP share a source limit. v0.7.2 requires no additional migration.

### If Try my AI reports “Please use HaloDesk from this website”

This error comes from the request-origin check before the website fetch. v0.7.1 accepts same-origin browser requests when Next.js sees an internal URL and the browser's origin exactly matches the configured HTTPS HaloDesk URL. In the Netlify project environment, set `HALODESK_BASE_URL` to the exact origin where you open HaloDesk, for example `https://halodesk-ai.netlify.app`. Use the same origin for your OAuth redirects. Locally, open `http://localhost:3000` with the matching base URL. v0.7.1 uses the same migration as v0.7.
