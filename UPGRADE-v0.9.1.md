# HaloDesk v0.9.1 · Owner testing

For an existing review, use **Resume previous preview** when a new scan reaches a limit. This opens the saved preview in the same browser while its session is active. Limit messages identify the budget and give the wait time when it has a reset window. A reply refused before the AI call leaves the preview message available.

## Set up an invited tester

Set these server environment variables for **Deploy Previews** in Netlify. Use the email of an existing HaloDesk owner account.

```dotenv
HALODESK_OWNER_PREVIEW_ENABLED=true
HALODESK_OWNER_BETA_EMAILS=your-owner-email@example.com
HALODESK_OWNER_PREVIEW_TEST_MODE=true
```

Redeploy, open `/owner/login` on the same preview domain, and sign in. Return to the landing page and scan the website. Review the capture, then test the chat. Use the existing deployment credentials and database.

An invited tester gets up to five scans and thirty replies or summaries per daily window, with up to twenty replies in one owner preview. The site-wide capacity still applies. Guest website preview has two scans per connection per hour and five messages per preview.
