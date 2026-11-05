# HaloDesk v0.5 — Windows quick start

1. Extract this complete project to a new folder. Keep your existing project and `.env.local` backup.
2. Use Node 22.16+ or 24 LTS. Run `npm ci` in the extracted folder.
3. Copy your **development** `.env.local`, or fill in the included `.env.example` and save it as `.env.local`. Do not paste secrets into client files.
4. On a development Neon branch already running v0.4.2, apply only `db/migrate-v0.5.sql`. No production database has been changed for you.
5. Set `HALODESK_PUBLIC_PREVIEW_ENABLED=true` for your development test. Configure `HALODESK_TRUST_PROXY` only when using a matching trusted hosting ingress.
6. Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run dev`.
7. Open `http://localhost:3000`, paste a real business website and review the extracted details. Check PDF/DOCX/XLSX/CSV/image uploads too.
8. Sign in to `/owner/login`. Use the reviewed preview in an assigned business, approve its facts, and test its `/b/SLUG` chatbot and booking confirmation.

Existing owner accounts, passwords, business IDs, service IDs and prior conversations stay in your database. The upgrade adds tables/columns; it does not reset them. Existing plans/quotas do not change until an admin assigns an access plan. Billing remains disabled.

For exact limitations, supported formats and production checks, read `README.md` and `DEVELOPMENT-REPORT.md`.
