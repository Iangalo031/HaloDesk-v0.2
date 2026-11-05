> Historical handoff/merge notes. For the current v0.5 implementation and setup, read README.md and DEVELOPMENT-REPORT.md.

# HaloDesk v12.6 — Next.js merge package

**Source archive supplied by user:** `HaloDesk-v0.2.zip`, whose internal package.json identifies **v0.4.2**.

## Ready to merge

The approved **v12.6** cinematic design is integrated at the Next.js homepage **`/`**.
This is an actual merged source tree, not a standalone HTML site or iframe.

- `app/page.tsx` — homepage replacement (one small component import).
- `components/marketing/HaloDeskLanding.tsx` — exact approved interactive markup and loader.
- `components/marketing/halodesk-landing.css` — landing CSS scoped to avoid altering dashboards and login pages.
- `public/halodesk-marketing/assets/` — three approved graphic assets.
- `public/halodesk-marketing/motion.js`, `app.js`, `file-import.js` — v12.6 intro, demo chat, file preview, pricing toggle.
- Existing `app/api/`, `app/owner/`, `app/dashboard/`, `lib/`, `db/`, `components/SmartImport.tsx` are preserved as supplied.

## Merge into an already-running repository

If your local repository matches the uploaded v0.4.2 source, copy only these paths into your project:

1. `app/page.tsx`
2. `components/marketing/` (whole folder)
3. `public/halodesk-marketing/` (whole folder)

Keep your `.env.local`, `node_modules`, database schema and app configuration unchanged.
**Do not run database migrations solely to add this landing page.**

## Windows PowerShell verification

```powershell
npm ci
npm run typecheck
npm run test:security
npm run build
npm run dev
```

Visit http://localhost:3000/ and check the homepage, then verify:
`/owner/login`, `/login`, `/privacy`, and the existing owner import page.

## Functional boundary: public preview vs authenticated workflows

- Website URL input: illustrative demo; **does not crawl or extract the URL**.
- File upload: browser-local selection/preview; **does not send files to the server**.
- Chatbot: sample scripted conversations, not real OpenAI output.
- Pricing: illustrative only; no billing.
- The real authenticated owner Smart Import endpoint already exists at `app/api/owner/import/route.ts`.
- In the next Work phase, connect public onboarding safely to a dedicated preview API and existing owner imports, with authentication, throttling, SSRF protection, file validation and privacy controls before production.

This is a real Next.js UI integration, **not** a claim that the public demo is connected to real AI.

## Notes

The approved marketing markup is kept as a trusted static fragment rendered by the React component to preserve design fidelity. Its three vanilla JS modules are loaded in order by the client component. When converting to reusable React state/components later, preserve the approved visual styling and behavior. No secrets or `.env.local` are included.

## Validation performed for this merge

- 37 existing source/security tests: passed.
- Newly created TSX components: parsed without TypeScript syntax diagnostics.
- Three original marketing JS files: passed `node --check`.
- ZIP contents checked for archive corruption; original API, authentication and database files compared byte-for-byte with the uploaded project.
- **Not verified**: full Next.js production build and rendered browser smoke tests. Dependency installation timed out in the packaging environment, and local browser navigation was blocked by the environment. Run the commands above on your Windows machine before deploying.
