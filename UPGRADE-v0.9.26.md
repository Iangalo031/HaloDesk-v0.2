# HaloDesk 0.9.26

The Netlify channel functions failed to start when the generated CommonJS bundle tried to load the ESM-only `jose` package with `require()`. This left incoming Messenger messages queued with zero attempts. Owner session, booking confirmation, and stock-alert token operations now load `jose` with native `import()` when they need it.

1. Deploy this release to the existing Netlify project with its current environment variables and Neon database migrated through v0.9.25.
2. After the production deploy is published, send a fresh text message from an authorized test profile to the connected Facebook Page.
3. Check **Channels → Message delivery** and confirm that the reply appears in Messenger. **Accepted by Meta** indicates Meta accepted the reply.

The scheduled worker also checks pending messages every minute on the published deploy. It can process earlier queued requests that are still eligible within the 24-hour reply window.
